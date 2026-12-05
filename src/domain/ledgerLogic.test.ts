import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBackupPayload,
  buildEngineeringRecord,
  buildMachineRecord,
  computeDashboardStats,
  computeMachineDossierSummary,
  createAuditLogEntry,
  createRevisionDraftFromApprovedRecord,
  createUniqueId,
  extractMonthKey,
  filterAndSortRecords,
  formatDateFR,
  formatDateTimeFR,
  formatMinutesToDuration,
  formatMonthYearFR,
  generateReportReference,
  getAvailableMonthsFromRecords,
  groupRecordsByMonth,
  isValidIsoDate,
  mergeLedgerData,
  normalizeMachineCode,
  parseAndValidateBackupJson,
  parseDurationToMinutes,
  validateMachineInput,
  validateRecordInput,
} from './ledgerLogic';
import {
  decryptBackupPayloadJson,
  encryptBackupPayloadJson,
  isEncryptedBackupJson,
  MIN_PASSPHRASE_LENGTH,
} from '../utils/backupCrypto';
import {
  adjustSparePartStockQty,
  ASSEMBLY_TEMPLATES,
  buildCanonicalShortDescription,
  buildCustomMachinePmPlan,
  computeFleetReliabilityMetrics,
  computeParetoFailureAnalytics,
  ensureMachineBomAndPmInitialized,
  generateIecFunctionalTag,
  generateNextSparePartSku,
  INITIAL_SPARE_PARTS_CATALOGUE,
  instantiateAssemblyTemplateOnMachine,
  ISO_FAILURE_CAUSES,
  ISO_FAILURE_MODES,
  ISO_MAINTENANCE_ACTIONS,
  upsertSparePartInCatalogue,
} from './isoCatalog';
import { DEFAULT_TECHNICIAN } from './recordMeta';
import { SEED_MACHINES, SEED_RECORDS } from './seedData';
import {
  computeBoundedStaggerDelay,
  computeLazyWindowState,
} from './lazyListLogic';

test('formatDateFR formats ISO dates to DD/MM/YYYY accurately', () => {
  assert.equal(formatDateFR('2026-11-11'), '11/11/2026');
  assert.equal(formatDateFR('2026-03-05'), '05/03/2026');
  assert.equal(formatDateFR(''), '—');
});

test('isValidIsoDate rejects impossible calendar dates and accepts valid leap days', () => {
  assert.equal(isValidIsoDate('2026-02-31'), false);
  assert.equal(isValidIsoDate('2026-13-01'), false);
  assert.equal(isValidIsoDate('2026-00-10'), false);
  assert.equal(isValidIsoDate('2025-02-29'), false);
  assert.equal(isValidIsoDate('2024-02-29'), true);
  assert.equal(isValidIsoDate('2026-11-29'), true);
});

test('normalizeMachineCode trims, uppercases, and replaces spaces with hyphens', () => {
  assert.equal(normalizeMachineCode('  elv 06 '), 'ELV-06');
  assert.equal(normalizeMachineCode('prm-11'), 'PRM-11');
});

test('createUniqueId generates distinct IDs even in synchronous bursts', () => {
  const ids = new Set<string>();
  for (let i = 0; i < 200; i++) {
    ids.add(createUniqueId('r'));
  }
  assert.equal(ids.size, 200);
});

test('generateReportReference avoids collisions after deletions by scanning max existing sequence', () => {
  const existingRefs = ['GMAO-RPT-2026-001', 'GMAO-RPT-2026-004', 'GMAO-PRV-2026-009'];
  assert.equal(
    generateReportReference('corrective', '2026-11-29', existingRefs),
    'GMAO-RPT-2026-005'
  );
  assert.equal(
    generateReportReference('preventive', '2026-11-29', existingRefs),
    'GMAO-PRV-2026-010'
  );
  assert.equal(
    generateReportReference('note', '2026-11-29', existingRefs),
    'GMAO-NOTE-2026-001'
  );
});

test('validateMachineInput enforces required fields and unique machine codes', () => {
  const dupResult = validateMachineInput(
    { code: 'elv-06', name: 'Autre chariot', family: 'Chariot Élévateur' },
    SEED_MACHINES
  );
  assert.equal(dupResult.valid, false);

  const sameIdResult = validateMachineInput(
    { id: 'm_elv06', code: 'ELV-06', name: 'Chariot élévateur 48V modifié', family: 'Chariot Élévateur' },
    SEED_MACHINES
  );
  assert.equal(sameIdResult.valid, true);

  const newValidResult = validateMachineInput(
    { code: 'LAS-02', name: 'Laser Fibre 6kW', family: 'Laser Fibre' },
    SEED_MACHINES
  );
  assert.equal(newValidResult.valid, true);
  if (newValidResult.valid) {
    assert.equal(newValidResult.normalizedCode, 'LAS-02');
  }
});

test('validateRecordInput checks machineId, referential integrity, calendar date, and title', () => {
  assert.equal(
    validateRecordInput({
      machineId: '',
      date: '2026-11-11',
      title: 'Test',
      type: 'corrective',
      status: 'Opérationnel',
    }).valid,
    false
  );

  // Rejects impossible date
  assert.equal(
    validateRecordInput(
      {
        machineId: 'm_elv06',
        date: '2026-02-31',
        title: 'Test date invalide',
        type: 'corrective',
        status: 'Opérationnel',
      },
      SEED_MACHINES
    ).valid,
    false
  );

  // Rejects unknown machine when machines registry is supplied
  assert.equal(
    validateRecordInput(
      {
        machineId: 'm_deleted',
        date: '2026-11-11',
        title: 'Machine absente',
        type: 'corrective',
        status: 'Opérationnel',
      },
      SEED_MACHINES
    ).valid,
    false
  );

  assert.equal(
    validateRecordInput(
      {
        machineId: 'm_elv06',
        date: '2026-11-11',
        title: 'Court-circuit chargeur 48V',
        type: 'corrective',
        status: 'Opérationnel',
      },
      SEED_MACHINES
    ).valid,
    true
  );
});

test('buildEngineeringRecord trims strings, clears RCA on non-corrective notes, and applies default technician', () => {
  const builtNote = buildEngineeringRecord(
    {
      refNumber: '  ',
      machineId: ' m_elv06 ',
      type: 'note',
      date: '2026-11-29',
      title: '  Astuce câblage E-Stop  ',
      status: 'Référence Technique',
      technician: '   ',
      summary: '  Principe de sécurité  ',
      rca: [{ id: '1', comp: 'Relais', constat: 'Collé', impact: 'Arrêt' }],
      actions: '  Vérifier tension bobine  ',
      recommendations: '  Norme EN ISO 16092  ',
      customFields: [
        { id: 'c1', label: ' Tension ', value: ' 24V DC ' },
        { id: 'c2', label: '   ', value: '   ' },
      ],
    },
    SEED_RECORDS,
    '2026-11-29T10:00:00.000Z'
  );

  assert.equal(builtNote.title, 'Astuce câblage E-Stop');
  assert.equal(builtNote.technician, DEFAULT_TECHNICIAN);
  assert.equal(builtNote.rca.length, 0);
  assert.equal(builtNote.customFields.length, 1);
  assert.equal(builtNote.customFields[0].value, '24V DC');
  assert.match(builtNote.refNumber, /^GMAO-NOTE-2026-\d{3}$/);
});

test('buildMachineRecord & computeMachineDossierSummary normalize and aggregate machine metrics', () => {
  const m = buildMachineRecord({
    normalizedCode: 'CMP-01',
    name: ' Compresseur Vis 37kW ',
    family: ' Compresseur ',
    zone: ' Local utilités ',
  });
  assert.equal(m.code, 'CMP-01');
  assert.equal(m.zone, 'Local utilités');

  const dossier = computeMachineDossierSummary('m_elv06', SEED_RECORDS);
  assert.equal(dossier.machineRecords.length > 0, true);
  assert.equal(
    dossier.correctiveCount + dossier.preventiveCount + dossier.noteCount,
    dossier.machineRecords.length
  );
  assert.ok(dossier.lastDate);
});

test('filterAndSortRecords searches across machine code, RCA rows, custom fields, and entry types', () => {
  const byFuse = filterAndSortRecords(SEED_RECORDS, SEED_MACHINES, {
    machineId: 'ALL',
    family: 'ALL',
    type: 'ALL',
    status: 'ALL',
    searchQuery: '30A DC',
  });
  assert.equal(byFuse.length, 1);
  assert.equal(byFuse[0].machineId, 'm_elv06');

  const byRca = filterAndSortRecords(SEED_RECORDS, SEED_MACHINES, {
    machineId: 'ALL',
    family: 'ALL',
    type: 'ALL',
    status: 'ALL',
    searchQuery: 'piquage sauvage 380V',
  });
  assert.equal(byRca.length, 1);
  assert.equal(byRca[0].machineId, 'm_prm11');

  const notesOnly = filterAndSortRecords(SEED_RECORDS, SEED_MACHINES, {
    machineId: 'ALL',
    family: 'ALL',
    type: 'note',
    status: 'ALL',
    searchQuery: 'Auto-Retraction',
  });
  assert.equal(notesOnly.length, 1);
  assert.equal(notesOnly[0].machineId, 'm_poi04');
});

test('parseAndValidateBackupJson imports v1/v2 backups, strips malformed nested array items, and deduplicates IDs', () => {
  const mixedJson = JSON.stringify({
    version: '1.0',
    exportedAt: '2026-11-11T00:00:00.000Z',
    machines: [
      { id: 'm_elv06', code: 'ELV-06', name: 'Chariot élévateur électrique 48V', family: 'Chariot Élévateur' },
      { id: 'm_elv06', code: 'ELV-06', name: 'Chariot élévateur électrique 48V v2', family: 'Chariot Élévateur' },
    ],
    records: [
      {
        id: 'r_init_elv06',
        machineId: 'm_elv06',
        type: 'corrective',
        date: '2026-02-31',
        title: 'Court-circuit chargeur 48V',
        status: 'Opérationnel',
        summary: 'Résumé test',
        rca: [null, 'corrupt', { comp: 'Câbles', constat: 'Isolant cisaillé', impact: 'Court-circuit' }],
        actions: 'Actions test',
        reco: 'Recommandation v1',
        customFields: [null, { label: 'Fusibles', value: '2x 30A DC' }],
      },
    ],
  });

  const parsed = parseAndValidateBackupJson(mixedJson);
  assert.equal(parsed.valid, true);
  if (parsed.valid) {
    assert.equal(parsed.machines.length, 1);
    assert.equal(parsed.machines[0].name, 'Chariot élévateur électrique 48V v2');
    assert.equal(parsed.records.length, 1);
    assert.equal(parsed.records[0].recommendations, 'Recommandation v1');
    assert.equal(parsed.records[0].rca.length, 1);
    assert.equal(parsed.records[0].rca[0].comp, 'Câbles');
    assert.equal(parsed.records[0].customFields.length, 1);
    assert.equal(parsed.records[0].customFields[0].value, '2x 30A DC');
    // Invalid 2026-02-31 date fell back to a valid ISO date
    assert.equal(isValidIsoDate(parsed.records[0].date), true);
  }
});

test('mergeLedgerData merges machines and records using Last-Write-Wins (updatedAt)', () => {
  const importedMachine = buildMachineRecord({
    id: 'm_new',
    normalizedCode: 'NEW-01',
    name: 'Nouvelle Presse',
    family: 'Presse Hydraulique',
  });
  const merged = mergeLedgerData(SEED_MACHINES, SEED_RECORDS, [importedMachine], []);
  assert.equal(merged.machines.length, SEED_MACHINES.length + 1);
  assert.equal(merged.records.length, SEED_RECORDS.length);

  // Test Last-Write-Wins: older imported record must NOT overwrite newer local record
  const localRec = {
    ...SEED_RECORDS[0],
    title: 'Version Locale Plus Récente',
    updatedAt: '2026-11-29T18:00:00.000Z',
  };
  const olderImportedRec = {
    ...SEED_RECORDS[0],
    title: 'Version Importée Obsolète',
    updatedAt: '2026-11-10T08:00:00.000Z',
  };
  const lwwKeepLocal = mergeLedgerData(SEED_MACHINES, [localRec], [], [olderImportedRec]);
  assert.equal(lwwKeepLocal.records[0].title, 'Version Locale Plus Récente');

  // Newer imported record MUST win over older local record
  const newerImportedRec = {
    ...SEED_RECORDS[0],
    title: 'Version Importée Plus Récente',
    updatedAt: '2026-11-30T09:00:00.000Z',
  };
  const lwwTakeImported = mergeLedgerData(SEED_MACHINES, [localRec], [], [newerImportedRec]);
  assert.equal(lwwTakeImported.records[0].title, 'Version Importée Plus Récente');
});

test('createRevisionDraftFromApprovedRecord increments revision number and unlocks approval', () => {
  const approved = {
    ...SEED_RECORDS[0],
    revision: 1,
    isApproved: true,
    approvedAt: '2026-11-11T15:00:00.000Z',
    approvedBy: 'Youssef — Ingénieur Maintenance',
  };

  const rev2 = createRevisionDraftFromApprovedRecord(approved);
  assert.equal(rev2.revision, 2);
  assert.equal(rev2.isApproved, false);
  assert.equal(rev2.approvedAt, undefined);
  assert.equal(rev2.approvedBy, undefined);
});

test('createAuditLogEntry & formatDateTimeFR produce well-formed audit records', () => {
  const entry = createAuditLogEntry({
    action: 'RECORD_APPROVED',
    targetCode: 'GMAO-RPT-2026-001',
    summary: 'Approbation et verrouillage',
    actor: 'Youssef — Ingénieur Maintenance',
    nowIso: '2026-11-29T14:30:00.000Z',
  });
  assert.equal(entry.action, 'RECORD_APPROVED');
  assert.equal(entry.targetCode, 'GMAO-RPT-2026-001');
  assert.match(formatDateTimeFR(entry.timestamp), /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
});

test('encryptBackupPayloadJson and decryptBackupPayloadJson round-trip AES-256-GCM encrypted backups', async () => {
  const payload = buildBackupPayload(SEED_MACHINES, SEED_RECORDS, []);
  const plainJson = JSON.stringify(payload);
  assert.equal(isEncryptedBackupJson(plainJson), false);

  const encryptedEnvelope = await encryptBackupPayloadJson(plainJson, 'MotDePasseUsine2026!');
  const encryptedJson = JSON.stringify(encryptedEnvelope);
  assert.equal(isEncryptedBackupJson(encryptedJson), true);

  const decryptedJson = await decryptBackupPayloadJson(encryptedJson, 'MotDePasseUsine2026!');
  const parsed = parseAndValidateBackupJson(decryptedJson);
  assert.equal(parsed.valid, true);
  if (parsed.valid) {
    assert.equal(parsed.machines.length, SEED_MACHINES.length);
    assert.equal(parsed.records.length, SEED_RECORDS.length);
  }

  // Wrong password must reject
  await assert.rejects(
    () => decryptBackupPayloadJson(encryptedJson, 'MauvaisMotDePasse'),
    /mot de passe incorrect/i
  );
});

test('extractMonthKey, formatMonthYearFR, and getAvailableMonthsFromRecords format and list archive months', () => {
  assert.equal(extractMonthKey('2026-11-11'), '2026-11');
  assert.equal(extractMonthKey('2026-10-22'), '2026-10');
  assert.equal(formatMonthYearFR('2026-11'), 'Novembre 2026');
  assert.equal(formatMonthYearFR('2026-10'), 'Octobre 2026');

  const months = getAvailableMonthsFromRecords(SEED_RECORDS);
  assert.equal(months.length, 2);
  assert.equal(months[0].value, '2026-11');
  assert.equal(months[0].label, 'Novembre 2026');
  assert.equal(months[0].count, 4);
  assert.equal(months[1].value, '2026-10');
  assert.equal(months[1].label, 'Octobre 2026');
  assert.equal(months[1].count, 1);
});

test('groupRecordsByMonth and filterAndSortRecords by month partition records accurately', () => {
  const groups = groupRecordsByMonth(SEED_RECORDS);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].monthKey, '2026-11');
  assert.equal(groups[0].records.length, 4);
  assert.equal(groups[1].monthKey, '2026-10');
  assert.equal(groups[1].records.length, 1);

  const octOnly = filterAndSortRecords(SEED_RECORDS, SEED_MACHINES, {
    machineId: 'ALL',
    family: 'ALL',
    type: 'ALL',
    status: 'ALL',
    month: '2026-10',
    searchQuery: '',
  });
  assert.equal(octOnly.length, 1);
  assert.equal(octOnly[0].id, 'r_poi04_oct_prev');
});

test('parseDurationToMinutes, formatMinutesToDuration, and computeDashboardStats aggregate GMAO KPIs', () => {
  assert.equal(parseDurationToMinutes('2h 15min'), 135);
  assert.equal(parseDurationToMinutes('3h 00min'), 180);
  assert.equal(parseDurationToMinutes('0h (Machine à l’arrêt)'), 0);
  assert.equal(parseDurationToMinutes('45min'), 45);
  assert.equal(formatMinutesToDuration(135 + 180 + 90 + 60), '7h 45m');

  const stats = computeDashboardStats(SEED_MACHINES, SEED_RECORDS);
  assert.equal(stats.totalRecords, 5);
  assert.equal(stats.totalMachines, 3);
  assert.equal(stats.correctiveCount, 2);
  assert.equal(stats.preventiveCount, 2);
  assert.equal(stats.noteCount, 1);
  assert.equal(stats.approvedCount, 3);
  assert.equal(stats.preventiveRatioPercent, 50);
  assert.equal(stats.totalDowntimeFormatted, '7h 45m');
  assert.equal(stats.totalWorkDurationFormatted, '8h 15m');
  assert.equal(stats.monthlyBreakdown.length, 2);
});

test('buildCanonicalShortDescription & generateNextSparePartSku follow eCl@ss / ISO 8000 Noun-Modifier rules', () => {
  const shortDesc = buildCanonicalShortDescription(
    'Courroie',
    'Trapézoidale',
    'Profil A - 13x8mm - L:940mm (A37)',
    'Gates / DIN 2215'
  );
  assert.equal(
    shortDesc,
    'COURROIE, TRAPÉZOIDALE, PROFIL A - 13X8MM - L:940MM (A37), GATES / DIN 2215'
  );

  // Existing catalogue has 10-02-0014 for COURROIE, so next must be 10-02-0015
  const nextBeltSku = generateNextSparePartSku('10', 'COURROIE', INITIAL_SPARE_PARTS_CATALOGUE);
  assert.equal(nextBeltSku, '10-02-0015');

  // Existing catalogue has 20-04-0001 and 20-04-0002 for FUSIBLE, so next must be 20-04-0003
  const nextFuseSku = generateNextSparePartSku('20', 'Fusible', INITIAL_SPARE_PARTS_CATALOGUE);
  assert.equal(nextFuseSku, '20-04-0003');
});

test('instantiateAssemblyTemplateOnMachine generates IEC 81346 Functional Tag and interpolates inherited EN 13306 PM tasks', () => {
  const testMachine = buildMachineRecord({
    id: 'm_test',
    normalizedCode: 'CNC-09',
    name: 'Centre Usinage 5 Axes',
    family: 'Fraiseuse CNC',
  });

  const { newNode, inheritedPmPlans } = instantiateAssemblyTemplateOnMachine(
    testMachine,
    'TPL-MTR-3PH',
    {
      customName: 'Moteur Broche Principale 15kW',
      customSpecs: {
        Puissance: '15 kW',
        'Courant In': '28.5 A',
      },
    }
  );

  assert.equal(newNode.tag, 'CNC09-PWR-M01');
  assert.equal(newNode.subSystem, 'SYS-PWR');
  assert.equal(newNode.criticality, 'A');
  assert.equal(newNode.nameplateSpecs['Courant In'], '28.5 A');
  assert.equal(inheritedPmPlans.length, 3);
  assert.equal(inheritedPmPlans[0].taskCode, 'PM-CNC09-PWR-M01-MON-01');
  assert.equal(inheritedPmPlans[0].isoActivity, 'MON');
  assert.equal(inheritedPmPlans[0].strategy, 'CBM');
  // Verify dynamic {{Courant In}} interpolation in acceptance criteria
  assert.equal(inheritedPmPlans[0].acceptanceCriteria.includes('28.5 A'), true);

  // Mounting a second motor on the same machine increments IEC 81346 tag to CNC09-PWR-M02
  const nextTag = generateIecFunctionalTag('CNC-09', 'SYS-PWR', 'M', [newNode]);
  assert.equal(nextTag, 'CNC09-PWR-M02');
});

test('ensureMachineBomAndPmInitialized performs Bottom-Up Reverse-Engineering and escalates Criticality to Class A', () => {
  const rawElv = SEED_MACHINES.find((m) => m.code === 'ELV-06')!;
  const customCmRecord = buildEngineeringRecord(
    {
      refNumber: 'GMAO-RPT-2026-099',
      machineId: rawElv.id,
      type: 'corrective',
      date: '2026-11-28',
      title: 'Rupture flexible haute pression tablier latéral',
      status: 'Opérationnel',
      downtime: '3h 30min', // 210 mins >= 120 mins threshold -> Auto-escalate to Class A!
      interventionDuration: '1h 45min',
      technician: DEFAULT_TECHNICIAN,
      summary: 'Fuite hydraulique tablier',
      rca: [
        {
          id: 'rca_rev_1',
          subSystem: 'SYS-PWR',
          comp: 'Flexible Hydraulique Tablier TDL',
          failureModeCode: 'ELP',
          failureCauseCode: 'WEA',
          maintenanceActionCode: 'RPL',
          sparePartSku: '30-02-0001',
          sparePartQty: 1,
          constat: 'Flexible percé par frottement',
          impact: 'Perte pression circuit auxiliaire',
        },
      ],
      actions: 'Remplacement flexible',
      recommendations: 'Ajouter gaine spirale anti-abrasion',
      customFields: [],
    },
    SEED_RECORDS
  );

  const enrichedElv = ensureMachineBomAndPmInitialized(rawElv, [
    ...SEED_RECORDS,
    customCmRecord,
  ]);

  assert.equal((enrichedElv.bomNodes || []).length, 3);
  const reverseNode = enrichedElv.bomNodes!.find(
    (n) => n.name === 'Flexible Hydraulique Tablier TDL'
  );
  assert.ok(reverseNode);
  assert.equal(reverseNode.source, 'REVERSE_CM');
  assert.equal(reverseNode.criticality, 'A');
  assert.equal(reverseNode.cumulativeDowntimeMinutes, 210);
  assert.equal(reverseNode.linkedSparePartSkus.includes('30-02-0001'), true);
});

test('computeFleetReliabilityMetrics calculates honest ISO 14224 MTTR, MTBF (null when <2 failures), and Auto-PM Feedback', () => {
  const reliability = computeFleetReliabilityMetrics(SEED_MACHINES, SEED_RECORDS);
  assert.ok(reliability.totalCriticalANodes >= 4);
  assert.equal(reliability.fleetMttrFormatted, '2h 00m');
  // Each seed machine has <= 1 corrective record, so MTBF must be null (never fabricated 30d)
  assert.equal(reliability.fleetMtbfDays, null);

  const elvMetric = reliability.machineMetrics.find((m) => m.machineCode === 'ELV-06');
  assert.ok(elvMetric);
  assert.equal(elvMetric.correctiveCount, 1);
  assert.equal(elvMetric.mtbfDays, null);
  assert.ok(elvMetric.autoPmRecommendation?.includes('ELV06-PWR-CHR01'));

  // With 2 corrective records 10 days apart on ELV-06, MTBF must equal exactly 10 days
  const secondElvFailure = buildEngineeringRecord(
    {
      refNumber: 'GMAO-RPT-2026-088',
      machineId: 'm_elv06',
      type: 'corrective',
      date: '2026-11-21', // 10 days after 2026-11-11
      title: 'Défaut ventilation chargeur 48V',
      status: 'Opérationnel',
      downtime: '1h 00min',
      interventionDuration: '45min',
      technician: DEFAULT_TECHNICIAN,
      summary: 'Ventilateur chargeur grippé',
      rca: [
        {
          id: 'rca_mtbf_1',
          subSystem: 'SYS-PWR',
          bomNodeTag: 'ELV06-PWR-CHR01',
          comp: 'Chargeur 48V',
          failureModeCode: 'OHE',
          failureCauseCode: 'CON',
          maintenanceActionCode: 'CLN',
          constat: 'Grille obstruée',
          impact: 'Mise en sécurité thermique',
        },
      ],
      actions: 'Nettoyage ventilateur et contrôle débit',
      recommendations: 'Soufflage mensuel',
      customFields: [],
    },
    SEED_RECORDS
  );
  const reliabilityMulti = computeFleetReliabilityMetrics(SEED_MACHINES, [
    ...SEED_RECORDS,
    secondElvFailure,
  ]);
  const elvMulti = reliabilityMulti.machineMetrics.find((m) => m.machineCode === 'ELV-06');
  assert.ok(elvMulti);
  assert.equal(elvMulti.mtbfDays, 10);
  assert.equal(reliabilityMulti.fleetMtbfDays, 10);
});

test('buildCustomMachinePmPlan and adjustSparePartStockQty manage preventive catalog and spare part stock safely', () => {
  const enrichedElv = ensureMachineBomAndPmInitialized(SEED_MACHINES[0], SEED_RECORDS);
  const customPm = buildCustomMachinePmPlan({
    machine: enrichedElv,
    bomNodeTag: 'ELV06-PWR-CHR01',
    isoActivity: 'MON',
    strategy: 'CBM',
    title: 'Thermographie infrarouge connecteur Anderson SB175 en fin de charge',
    frequencyValue: 15,
    frequencyUnit: 'DAYS',
    machineCondition: 'SHUTDOWN',
    acceptanceCriteria: 'Température cosses < 45°C · Écart inter-pôles < 3°C',
    linkedSparePartSku: '20-04-0001',
  });

  assert.equal(customPm.taskCode, 'PM-ELV06-PWR-CHR01-MON-05');
  assert.equal(customPm.isoActivity, 'MON');
  assert.equal(customPm.strategy, 'CBM');
  assert.equal(customPm.frequencyValue, 15);

  const updatedParts = adjustSparePartStockQty(INITIAL_SPARE_PARTS_CATALOGUE, '20-04-0001', -2);
  const fuse = updatedParts.find((p) => p.sku === '20-04-0001')!;
  assert.equal(fuse.stockQty, 4);

  // Cannot drop below zero
  const clampedParts = adjustSparePartStockQty(updatedParts, '20-04-0001', -99);
  assert.equal(clampedParts.find((p) => p.sku === '20-04-0001')!.stockQty, 0);
});

test('ISO 14224 & eCl@ss referential integrity: zero broken foreign keys across modes, causes, actions, templates, and default SKUs', () => {
  const causeCodes = new Set(ISO_FAILURE_CAUSES.map((c) => c.code));
  const actionCodes = new Set(ISO_MAINTENANCE_ACTIONS.map((a) => a.code));
  const modeCodes = new Set(ISO_FAILURE_MODES.map((m) => m.code));
  const spareSkus = new Set(INITIAL_SPARE_PARTS_CATALOGUE.map((p) => p.sku));

  for (const mode of ISO_FAILURE_MODES) {
    for (const causeCode of mode.suggestedCauseCodes) {
      assert.equal(
        causeCodes.has(causeCode),
        true,
        `Failure mode ${mode.code} references unknown cause ${causeCode}`
      );
    }
  }

  for (const cause of ISO_FAILURE_CAUSES) {
    for (const actionCode of cause.suggestedActionCodes) {
      assert.equal(
        actionCodes.has(actionCode),
        true,
        `Failure cause ${cause.code} references unknown action ${actionCode}`
      );
    }
  }

  for (const tpl of ASSEMBLY_TEMPLATES) {
    for (const modeCode of tpl.allowedFailureModeCodes) {
      assert.equal(
        modeCodes.has(modeCode),
        true,
        `Template ${tpl.id} references unknown failure mode ${modeCode}`
      );
    }
    for (const sku of tpl.defaultSparePartSkus) {
      assert.equal(
        spareSkus.has(sku),
        true,
        `Template ${tpl.id} references missing default spare part SKU ${sku}`
      );
    }
  }
});

test('ensureMachineBomAndPmInitialized never double-counts downtime across multi-RCA rows of the same corrective incident', () => {
  const rawElv = SEED_MACHINES.find((m) => m.code === 'ELV-06')!;
  const enrichedElv = ensureMachineBomAndPmInitialized(rawElv, SEED_RECORDS);
  const chargerNode = (enrichedElv.bomNodes || []).find((n) => n.tag === 'ELV06-PWR-CHR01');
  assert.ok(chargerNode);
  // Seed record r_init_elv06 has 3 RCA rows all mapped to ELV06-PWR-CHR01 with downtime "2h 15min" (135m).
  // Must count as 1 incident and 135 minutes, NOT 3 incidents / 405 minutes.
  assert.equal(chargerNode.failureCount, 1);
  assert.equal(chargerNode.cumulativeDowntimeMinutes, 135);
});

test('upsertSparePartInCatalogue enforces zero-duplicate eCl@ss SKUs and merges linkedMachineTags', () => {
  const initialCount = INITIAL_SPARE_PARTS_CATALOGUE.length;
  const dupResult = upsertSparePartInCatalogue(INITIAL_SPARE_PARTS_CATALOGUE, {
    domainPrefix: '20',
    groupNoun: '  fusible ',
    typeModifier: 'DC Forme U',
    designationSpecs: '30A - 80V DC (Sortie Redresseur)',
    oemStandard: 'DIN 43560 / CHARGEUR 48V',
    criticality: 'A',
    stockQty: 2,
    reorderPoint: 4,
    linkedMachineTag: 'ELV09-PWR-CHR01',
  });

  assert.equal(dupResult.wasExisting, true);
  assert.equal(dupResult.parts.length, initialCount);
  assert.equal(dupResult.item.sku, '20-04-0001');
  assert.equal(dupResult.item.linkedMachineTags.includes('ELV09-PWR-CHR01'), true);
  assert.equal(dupResult.item.linkedMachineTags.includes('ELV06-PWR-CHR01'), true);

  const freshResult = upsertSparePartInCatalogue(dupResult.parts, {
    domainPrefix: '10',
    groupNoun: 'Roulement',
    typeModifier: 'À Billes',
    designationSpecs: '6308-2RS · 40x90x23mm',
    oemStandard: 'SKF Explorer',
    criticality: 'A',
    stockQty: 3,
    reorderPoint: 2,
    linkedMachineTag: 'PRM-11',
  });
  assert.equal(freshResult.wasExisting, false);
  assert.equal(freshResult.parts.length, initialCount + 1);
  assert.equal(freshResult.item.sku, '10-01-0002');
});

test('computeParetoFailureAnalytics ranks ISO 14224 failure modes and causes with cumulative 80/20 percentages', () => {
  const pareto = computeParetoFailureAnalytics(SEED_RECORDS);
  assert.equal(pareto.totalTaggedRcaRows, 6);
  assert.ok(pareto.failureModes.length >= 2);
  assert.ok(pareto.failureCauses.length >= 2);
  assert.equal(pareto.failureModes[pareto.failureModes.length - 1].cumulativePercent, 100);
  assert.equal(pareto.failureCauses[pareto.failureCauses.length - 1].cumulativePercent, 100);
  // Verify descending sort by count then downtime
  for (let i = 1; i < pareto.failureModes.length; i++) {
    assert.ok(pareto.failureModes[i - 1].count >= pareto.failureModes[i].count);
  }
});

test('Backup v2.2 round-trip and mergeLedgerData preserve BOM trees, PM plans, ISO 14224 RCA codes, machine metadata, and spareParts', () => {
  const enrichedMachines = SEED_MACHINES.map((m) => ({
    ...ensureMachineBomAndPmInitialized(m, SEED_RECORDS),
    serialNumber: `SN-${m.code}-2026`,
    manufacturer: 'Atlas Industrielle',
    powerRating: '15 kW / 400V',
  }));

  const payload = buildBackupPayload(
    enrichedMachines,
    SEED_RECORDS,
    [],
    INITIAL_SPARE_PARTS_CATALOGUE
  );
  assert.equal(payload.schemaVersion, '2.2');
  assert.equal(payload.spareParts?.length, INITIAL_SPARE_PARTS_CATALOGUE.length);

  const parsed = parseAndValidateBackupJson(JSON.stringify(payload));
  assert.equal(parsed.valid, true);
  if (parsed.valid) {
    const elv = parsed.machines.find((m) => m.code === 'ELV-06')!;
    assert.equal(elv.serialNumber, 'SN-ELV-06-2026');
    assert.equal(elv.manufacturer, 'Atlas Industrielle');
    assert.equal(elv.powerRating, '15 kW / 400V');
    assert.ok((elv.bomNodes || []).length >= 2);
    assert.ok((elv.pmPlans || []).length >= 2);

    const origElvRec = SEED_RECORDS.find((r) => r.id === 'r_init_elv06')!;
    const elvRec = parsed.records.find((r) => r.id === 'r_init_elv06')!;
    assert.equal(elvRec.rca[0].subSystem, origElvRec.rca[0].subSystem);
    assert.equal(elvRec.rca[0].bomNodeTag, origElvRec.rca[0].bomNodeTag);
    assert.equal(elvRec.rca[0].failureModeCode, origElvRec.rca[0].failureModeCode);
    assert.equal(elvRec.rca[0].failureCauseCode, origElvRec.rca[0].failureCauseCode);
    assert.equal(elvRec.rca[0].maintenanceActionCode, origElvRec.rca[0].maintenanceActionCode);
    assert.equal(elvRec.rca[1].sparePartSku, origElvRec.rca[1].sparePartSku);
    assert.equal(elvRec.rca[1].sparePartQty, origElvRec.rca[1].sparePartQty);

    assert.equal(parsed.spareParts.length, INITIAL_SPARE_PARTS_CATALOGUE.length);

    // Merge spare parts: must union linkedMachineTags without losing existing stock
    const incomingPart = {
      ...INITIAL_SPARE_PARTS_CATALOGUE[0],
      linkedMachineTags: ['NEW-99'],
    };
    const merged = mergeLedgerData(
      enrichedMachines,
      SEED_RECORDS,
      [],
      [],
      INITIAL_SPARE_PARTS_CATALOGUE,
      [incomingPart]
    );
    const mergedSku = merged.spareParts.find((p) => p.sku === incomingPart.sku)!;
    assert.equal(mergedSku.linkedMachineTags.includes('NEW-99'), true);
    assert.equal(
      mergedSku.linkedMachineTags.includes(INITIAL_SPARE_PARTS_CATALOGUE[0].linkedMachineTags[0]),
      true
    );
  }
});

test('backupCrypto enforces passphrase policy and blocks PBKDF2 DoS & malformed IV/salt envelopes', async () => {
  const sample = JSON.stringify({ test: true });

  // Reject short passphrases (< MIN_PASSPHRASE_LENGTH)
  assert.equal(MIN_PASSPHRASE_LENGTH, 8);
  await assert.rejects(
    () => encryptBackupPayloadJson(sample, '1234567'),
    /au moins 8 caractères/i
  );

  const validEnvelope = await encryptBackupPayloadJson(sample, 'UsineSecurisee#2026');

  // PoC 1: Reject excessive PBKDF2 iterations (CPU exhaustion DoS attack)
  const dosEnvelope = JSON.stringify({ ...validEnvelope, iterations: 999_999_999 });
  await assert.rejects(
    () => decryptBackupPayloadJson(dosEnvelope, 'UsineSecurisee#2026'),
    /itérations PBKDF2/i
  );

  // PoC 2: Reject dangerously weak PBKDF2 iterations (downgrade attack)
  const weakEnvelope = JSON.stringify({ ...validEnvelope, iterations: 1000 });
  await assert.rejects(
    () => decryptBackupPayloadJson(weakEnvelope, 'UsineSecurisee#2026'),
    /itérations PBKDF2/i
  );

  // PoC 3: Reject malformed IV byte length (AES-GCM requires exactly 12 bytes)
  const badIvEnvelope = JSON.stringify({ ...validEnvelope, ivBase64: 'AAAA' });
  await assert.rejects(
    () => decryptBackupPayloadJson(badIvEnvelope, 'UsineSecurisee#2026'),
    /IV 12 o/i
  );
});

test('filterAndSortRecords indexes ISO 14224 codes, IEC 81346 functional tags, and eCl@ss SKUs', () => {
  const byIsoCode = filterAndSortRecords(SEED_RECORDS, SEED_MACHINES, {
    machineId: 'ALL',
    family: 'ALL',
    type: 'ALL',
    status: 'ALL',
    searchQuery: 'SHC',
  });
  assert.equal(byIsoCode.length, 1);
  assert.equal(byIsoCode[0].id, 'r_init_elv06');

  const byIecTag = filterAndSortRecords(SEED_RECORDS, SEED_MACHINES, {
    machineId: 'ALL',
    family: 'ALL',
    type: 'ALL',
    status: 'ALL',
    searchQuery: 'ELV06-PWR-CHR01',
  });
  assert.equal(byIecTag.length, 1);
  assert.equal(byIecTag[0].id, 'r_init_elv06');

  const bySku = filterAndSortRecords(SEED_RECORDS, SEED_MACHINES, {
    machineId: 'ALL',
    family: 'ALL',
    type: 'ALL',
    status: 'ALL',
    searchQuery: '20-04-0001',
  });
  assert.equal(bySku.length, 1);
  assert.equal(bySku[0].id, 'r_init_elv06');
});

test('computeLazyWindowState & computeBoundedStaggerDelay enforce ListView.builder O(batch) windowing up to 100k+ items', () => {
  // Empty list
  const emptyState = computeLazyWindowState({
    totalItems: 0,
    currentLimit: 20,
    batchSize: 20,
  });
  assert.equal(emptyState.visibleCount, 0);
  assert.equal(emptyState.remainingCount, 0);
  assert.equal(emptyState.hasMore, false);
  assert.equal(emptyState.progressPercent, 100);

  // Small list (< batchSize)
  const smallState = computeLazyWindowState({
    totalItems: 7,
    currentLimit: 20,
    batchSize: 20,
  });
  assert.equal(smallState.visibleCount, 7);
  assert.equal(smallState.remainingCount, 0);
  assert.equal(smallState.hasMore, false);
  assert.equal(smallState.nextBatchCount, 0);

  // Massive industrial catalog (100,000 items)
  const massiveState = computeLazyWindowState({
    totalItems: 100_000,
    currentLimit: 20,
    batchSize: 20,
  });
  assert.equal(massiveState.visibleCount, 20);
  assert.equal(massiveState.remainingCount, 99_980);
  assert.equal(massiveState.hasMore, true);
  assert.equal(massiveState.nextBatchCount, 20);

  // Near-end boundary (45 items, currentLimit 40, batchSize 20)
  const nearEnd = computeLazyWindowState({
    totalItems: 45,
    currentLimit: 40,
    batchSize: 20,
  });
  assert.equal(nearEnd.visibleCount, 40);
  assert.equal(nearEnd.remainingCount, 5);
  assert.equal(nearEnd.hasMore, true);
  assert.equal(nearEnd.nextBatchCount, 5);

  // Bounded stagger delay never exceeds maxDelaySeconds even at index 5,000
  assert.equal(computeBoundedStaggerDelay(0, 20, 0.03, 0.18), 0);
  assert.equal(computeBoundedStaggerDelay(2, 20, 0.03, 0.18), 0.06);
  assert.equal(computeBoundedStaggerDelay(19, 20, 0.03, 0.18), 0.18);
  assert.equal(computeBoundedStaggerDelay(5000, 20, 0.03, 0.18), 0);
  assert.equal(computeBoundedStaggerDelay(5015, 20, 0.03, 0.18), 0.18);
});

