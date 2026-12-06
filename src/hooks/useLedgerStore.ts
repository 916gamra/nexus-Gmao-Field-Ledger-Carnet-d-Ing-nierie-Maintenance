import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AuditLogEntry,
  CriticalityClass,
  EngineeringRecord,
  IsoPmActivityCode,
  Machine,
  MachineConditionType,
  MachinePmPlanItem,
  MachineSubSystemCode,
  PmStrategyType,
  SparePartCatalogueItem,
  SparePartDomainPrefix,
} from '../domain/types';
import { SEED_MACHINES, SEED_RECORDS } from '../domain/seedData';
import { createAuditLogEntry, mergeLedgerData } from '../domain/ledgerLogic';
import {
  adjustSparePartStockQty,
  buildCustomMachinePmPlan,
  ensureMachineBomAndPmInitialized,
  INITIAL_SPARE_PARTS_CATALOGUE,
  instantiateAssemblyTemplateOnMachine,
  upsertSparePartInCatalogue,
} from '../domain/isoCatalog';
import { applyOneTapPmCompletion } from '../domain/preventiveCalendarLogic';
import {
  loadLedgerData,
  persistLedgerData,
  PersistentStorageDiagnostics,
  requestAndInspectPersistentStorage,
  StorageBackendType,
} from '../storage/db';

export function useLedgerStore() {
  const [rawMachines, setRawMachines] = useState<Machine[]>(SEED_MACHINES);
  const [records, setRecords] = useState<EngineeringRecord[]>(SEED_RECORDS);
  const [spareParts, setSpareParts] = useState<SparePartCatalogueItem[]>(
    INITIAL_SPARE_PARTS_CATALOGUE
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [storageBackend, setStorageBackend] = useState<StorageBackendType>('IndexedDB');
  const [storageDiagnostics, setStorageDiagnostics] = useState<PersistentStorageDiagnostics>({
    persisted: false,
    supported: true,
    usageBytes: 0,
    quotaBytes: 0,
  });
  const [isLoaded, setIsLoaded] = useState(false);

  // Every machine is enriched with its IEC 81346 3-System BOM tree, inherited PM plans, and Reverse-Engineered CM failure history
  const machines = useMemo(
    () => rawMachines.map((m) => ensureMachineBomAndPmInitialized(m, records)),
    [rawMachines, records]
  );

  const mountedRef = useRef(true);
  const machinesRef = useRef<Machine[]>(machines);
  const recordsRef = useRef<EngineeringRecord[]>(records);
  const sparePartsRef = useRef<SparePartCatalogueItem[]>(spareParts);
  const auditLogsRef = useRef<AuditLogEntry[]>(auditLogs);
  machinesRef.current = machines;
  recordsRef.current = records;
  sparePartsRef.current = spareParts;
  auditLogsRef.current = auditLogs;

  const refreshStorageDiagnostics = useCallback(async () => {
    const diag = await requestAndInspectPersistentStorage();
    if (mountedRef.current) {
      setStorageDiagnostics(diag);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    Promise.all([loadLedgerData(), requestAndInspectPersistentStorage()]).then(
      ([data, diag]) => {
        if (!mountedRef.current) return;
        setRawMachines(data.machines);
        setRecords(data.records);
        setAuditLogs(data.auditLogs);
        setSpareParts(data.spareParts);
        setStorageBackend(data.backend);
        setStorageDiagnostics(diag);
        setIsLoaded(true);
      }
    );
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const syncData = useCallback(
    async (
      nextMachines: Machine[],
      nextRecords: EngineeringRecord[],
      nextAuditLogs: AuditLogEntry[] = auditLogsRef.current,
      nextSpareParts: SparePartCatalogueItem[] = sparePartsRef.current
    ) => {
      const enrichedMachines = nextMachines.map((m) =>
        ensureMachineBomAndPmInitialized(m, nextRecords)
      );
      machinesRef.current = enrichedMachines;
      recordsRef.current = nextRecords;
      auditLogsRef.current = nextAuditLogs;
      sparePartsRef.current = nextSpareParts;
      setRawMachines(enrichedMachines);
      setRecords(nextRecords);
      setAuditLogs(nextAuditLogs);
      setSpareParts(nextSpareParts);

      const backend = await persistLedgerData(
        enrichedMachines,
        nextRecords,
        nextAuditLogs,
        nextSpareParts
      );
      if (mountedRef.current) {
        setStorageBackend(backend);
        void refreshStorageDiagnostics();
      }
    },
    [refreshStorageDiagnostics]
  );

  const addSparePartToCatalogue = useCallback(
    (draft: {
      domainPrefix: SparePartDomainPrefix;
      groupNoun: string;
      typeModifier: string;
      designationSpecs: string;
      oemStandard?: string;
      stockQty?: number;
      reorderPoint?: number;
      criticality?: CriticalityClass;
      linkedMachineTag?: string;
    }): SparePartCatalogueItem => {
      const { item, parts: nextParts } = upsertSparePartInCatalogue(
        sparePartsRef.current,
        draft
      );

      sparePartsRef.current = nextParts;
      setSpareParts(nextParts);
      void persistLedgerData(
        machinesRef.current,
        recordsRef.current,
        auditLogsRef.current,
        nextParts
      );
      return item;
    },
    []
  );

  const installAssemblyTemplate = useCallback(
    async (
      machineId: string,
      templateId: string,
      options?: {
        customName?: string;
        subSystem?: MachineSubSystemCode;
        customSpecs?: Record<string, string>;
        criticality?: CriticalityClass;
      }
    ): Promise<string | null> => {
      const targetMachine = machinesRef.current.find((m) => m.id === machineId);
      if (!targetMachine) return null;

      const { newNode, inheritedPmPlans } = instantiateAssemblyTemplateOnMachine(
        targetMachine,
        templateId,
        options
      );

      const updatedMachine: Machine = {
        ...targetMachine,
        bomNodes: [...(targetMachine.bomNodes || []), newNode],
        pmPlans: [...(targetMachine.pmPlans || []), ...inheritedPmPlans],
        updatedAt: new Date().toISOString(),
      };

      // Link default spare parts to this new Functional Location Tag
      const nextParts = sparePartsRef.current.map((sp) => {
        if (
          newNode.linkedSparePartSkus.includes(sp.sku) &&
          !sp.linkedMachineTags.includes(newNode.tag)
        ) {
          return {
            ...sp,
            linkedMachineTags: [...sp.linkedMachineTags, newNode.tag],
          };
        }
        return sp;
      });

      const nextMachines = machinesRef.current.map((m) =>
        m.id === machineId ? updatedMachine : m
      );

      const auditEntry = createAuditLogEntry({
        action: 'MACHINE_UPDATED',
        targetCode: `${targetMachine.code} · ${newNode.tag}`,
        summary: `Installation standard IEC 81346 « ${newNode.name} » (${newNode.tag}) + Héritage automatique de ${inheritedPmPlans.length} gamme(s) préventive(s) EN 13306.`,
      });

      await syncData(
        nextMachines,
        recordsRef.current,
        [auditEntry, ...auditLogsRef.current],
        nextParts
      );

      return newNode.tag;
    },
    [syncData]
  );

  const saveRecord = useCallback(
    async (savedRecord: EngineeringRecord): Promise<boolean> => {
      const currentRecords = recordsRef.current;
      const previous = currentRecords.find((r) => r.id === savedRecord.id);
      const exists = Boolean(previous);

      const nextRecords = exists
        ? currentRecords.map((r) => (r.id === savedRecord.id ? savedRecord : r))
        : [savedRecord, ...currentRecords];

      const targetMachine = machinesRef.current.find((m) => m.id === savedRecord.machineId);
      const machineCode = targetMachine?.code || 'N/A';

      // Reverse Engineering: link any consumed spare part SKUs in RCA rows to the Functional Location Tag
      let nextParts = sparePartsRef.current;
      if (savedRecord.type === 'corrective' && savedRecord.rca?.length > 0) {
        let partsChanged = false;
        const candidateParts = sparePartsRef.current.map((sp) => {
          let updatedSp = sp;
          for (const row of savedRecord.rca) {
            if (row.sparePartSku === sp.sku) {
              const tagToLink = row.bomNodeTag || `${machineCode}-PWR`;
              if (!updatedSp.linkedMachineTags.includes(tagToLink)) {
                updatedSp = {
                  ...updatedSp,
                  linkedMachineTags: [...updatedSp.linkedMachineTags, tagToLink],
                };
                partsChanged = true;
              }
              if (!exists && row.sparePartQty && row.sparePartQty > 0) {
                updatedSp = {
                  ...updatedSp,
                  stockQty: Math.max(0, updatedSp.stockQty - row.sparePartQty),
                };
                partsChanged = true;
              }
            }
          }
          return updatedSp;
        });

        if (partsChanged) {
          nextParts = candidateParts;
        }
      }

      const newAudits: AuditLogEntry[] = [];
      const isNewRevision =
        exists && (savedRecord.revision || 1) > (previous?.revision || 1);

      newAudits.push(
        createAuditLogEntry({
          actor: savedRecord.technician,
          action: isNewRevision
            ? 'RECORD_NEW_REVISION'
            : exists
            ? 'RECORD_UPDATED'
            : 'RECORD_CREATED',
          targetCode: `${savedRecord.refNumber} (${machineCode})`,
          summary: isNewRevision
            ? `Révision Rév. ${savedRecord.revision} enregistrée : ${savedRecord.title}`
            : `${exists ? 'Mise à jour' : 'Création'} fiche [${savedRecord.status}] : ${savedRecord.title}`,
        })
      );

      if (
        savedRecord.safetyNote &&
        savedRecord.safetyNote !== (previous?.safetyNote || '')
      ) {
        newAudits.push(
          createAuditLogEntry({
            actor: savedRecord.technician,
            action: 'LOTO_SAFETY_UPDATED',
            targetCode: `${machineCode} · ${savedRecord.refNumber}`,
            summary: `Consignation LOTO / HSE : ${savedRecord.safetyNote}`,
          })
        );
      }

      if (savedRecord.isApproved && !previous?.isApproved) {
        newAudits.push(
          createAuditLogEntry({
            actor: savedRecord.approvedBy || savedRecord.technician,
            action: 'RECORD_APPROVED',
            targetCode: `${savedRecord.refNumber} (Rév. ${savedRecord.revision || 1})`,
            summary: `Approbation et verrouillage officiel de la fiche technique.`,
          })
        );
      }

      const nextAuditLogs = [...newAudits, ...auditLogsRef.current].slice(0, 300);
      await syncData(machinesRef.current, nextRecords, nextAuditLogs, nextParts);
      return exists;
    },
    [syncData]
  );

  const approveRecord = useCallback(
    async (recordId: string, approverName?: string) => {
      const target = recordsRef.current.find((r) => r.id === recordId);
      if (!target || target.isApproved) return;

      const nowIso = new Date().toISOString();
      const actor = (approverName || target.technician || '').trim();
      const updatedRecord: EngineeringRecord = {
        ...target,
        isApproved: true,
        approvedAt: nowIso,
        approvedBy: actor || target.technician,
        updatedAt: nowIso,
      };

      const nextRecords = recordsRef.current.map((r) =>
        r.id === recordId ? updatedRecord : r
      );
      const auditEntry = createAuditLogEntry({
        actor: updatedRecord.approvedBy,
        action: 'RECORD_APPROVED',
        targetCode: `${updatedRecord.refNumber} (Rév. ${updatedRecord.revision || 1})`,
        summary: `Rapport approuvé et verrouillé en lecture seule (${updatedRecord.title}).`,
        nowIso,
      });

      await syncData(machinesRef.current, nextRecords, [
        auditEntry,
        ...auditLogsRef.current,
      ]);
    },
    [syncData]
  );

  const deleteRecord = useCallback(
    async (recordId: string) => {
      const target = recordsRef.current.find((r) => r.id === recordId);
      const nextRecords = recordsRef.current.filter((r) => r.id !== recordId);
      const nextAuditLogs = target
        ? [
            createAuditLogEntry({
              actor: target.technician,
              action: 'RECORD_DELETED',
              targetCode: target.refNumber,
              summary: `Suppression de l'entrée « ${target.title} ».`,
            }),
            ...auditLogsRef.current,
          ]
        : auditLogsRef.current;

      await syncData(machinesRef.current, nextRecords, nextAuditLogs);
    },
    [syncData]
  );

  const saveMachine = useCallback(
    async (savedMachine: Machine): Promise<boolean> => {
      const currentMachines = machinesRef.current;
      const existing = currentMachines.find((m) => m.id === savedMachine.id);
      const exists = Boolean(existing);
      const mergedMachine: Machine = existing
        ? {
            ...savedMachine,
            bomNodes: savedMachine.bomNodes || existing.bomNodes,
            pmPlans: savedMachine.pmPlans || existing.pmPlans,
          }
        : savedMachine;

      const nextMachines = exists
        ? currentMachines.map((m) => (m.id === savedMachine.id ? mergedMachine : m))
        : [...currentMachines, mergedMachine];

      const auditEntry = createAuditLogEntry({
        action: exists ? 'MACHINE_UPDATED' : 'MACHINE_CREATED',
        targetCode: savedMachine.code,
        summary: `${exists ? 'Modification' : 'Référencement'} machine : ${savedMachine.name} (${savedMachine.family}).`,
      });

      await syncData(nextMachines, recordsRef.current, [
        auditEntry,
        ...auditLogsRef.current,
      ]);
      return exists;
    },
    [syncData]
  );

  const deleteMachineWithRecords = useCallback(
    async (machineId: string) => {
      const target = machinesRef.current.find((m) => m.id === machineId);
      const nextMachines = machinesRef.current.filter((m) => m.id !== machineId);
      const nextRecords = recordsRef.current.filter((r) => r.machineId !== machineId);

      const nextAuditLogs = target
        ? [
            createAuditLogEntry({
              action: 'MACHINE_DELETED',
              targetCode: target.code,
              summary: `Suppression de la machine ${target.code} (${target.name}) et de ses fiches rattachées.`,
            }),
            ...auditLogsRef.current,
          ]
        : auditLogsRef.current;

      await syncData(nextMachines, nextRecords, nextAuditLogs);
    },
    [syncData]
  );

  const importData = useCallback(
    async (
      importedMachines: Machine[],
      importedRecords: EngineeringRecord[],
      mode: 'merge' | 'replace',
      importedAuditLogs: AuditLogEntry[] = [],
      importedSpareParts: SparePartCatalogueItem[] = []
    ) => {
      const importAudit = createAuditLogEntry({
        action: 'BACKUP_IMPORTED',
        targetCode: mode === 'replace' ? 'REMPLACEMENT' : 'FUSION-LWW',
        summary: `Importation JSON (${importedMachines.length} machines, ${importedRecords.length} fiches, ${importedSpareParts.length} SKUs) en mode ${mode === 'replace' ? 'remplacement' : 'fusion horodatée (updatedAt)'}.`,
      });

      if (mode === 'replace') {
        const nextSpares =
          importedSpareParts.length > 0
            ? importedSpareParts
            : [...sparePartsRef.current];
        await syncData(
          importedMachines,
          importedRecords,
          [importAudit, ...importedAuditLogs],
          nextSpares
        );
        return;
      }
      const merged = mergeLedgerData(
        machinesRef.current,
        recordsRef.current,
        importedMachines,
        importedRecords,
        sparePartsRef.current,
        importedSpareParts
      );
      await syncData(
        merged.machines,
        merged.records,
        [importAudit, ...auditLogsRef.current],
        merged.spareParts
      );
    },
    [syncData]
  );

  const restoreSeedData = useCallback(async () => {
    const resetAudit = createAuditLogEntry({
      action: 'BACKUP_IMPORTED',
      targetCode: 'SEED-INIT',
      summary: 'Restauration du jeu de données de référence industrielle (ELV-06, PRM-11, POI-04).',
    });
    await syncData(
      [...SEED_MACHINES],
      [...SEED_RECORDS],
      [resetAudit],
      [...INITIAL_SPARE_PARTS_CATALOGUE]
    );
  }, [syncData]);

  const updateSparePartStock = useCallback((sku: string, delta: number) => {
    const nextParts = adjustSparePartStockQty(sparePartsRef.current, sku, delta);
    sparePartsRef.current = nextParts;
    setSpareParts(nextParts);
    void persistLedgerData(
      machinesRef.current,
      recordsRef.current,
      auditLogsRef.current,
      nextParts
    );
  }, []);

  const addCustomPmPlanToMachine = useCallback(
    async (input: {
      machineId: string;
      bomNodeTag: string;
      isoActivity: IsoPmActivityCode;
      strategy: PmStrategyType;
      title: string;
      frequencyValue: number;
      frequencyUnit: 'DAYS' | 'HOURS' | 'CYCLES';
      machineCondition: MachineConditionType;
      acceptanceCriteria: string;
      linkedSparePartSku?: string;
      nextDueDate?: string;
      scheduledTime?: string;
      standardProcedureSteps?: string[];
    }): Promise<MachinePmPlanItem | null> => {
      const targetMachine = machinesRef.current.find((m) => m.id === input.machineId);
      if (!targetMachine) return null;

      const basePlan = buildCustomMachinePmPlan({
        machine: targetMachine,
        bomNodeTag: input.bomNodeTag,
        isoActivity: input.isoActivity,
        strategy: input.strategy,
        title: input.title,
        frequencyValue: input.frequencyValue,
        frequencyUnit: input.frequencyUnit,
        machineCondition: input.machineCondition,
        acceptanceCriteria: input.acceptanceCriteria,
        linkedSparePartSku: input.linkedSparePartSku,
      });

      const newPlan: MachinePmPlanItem = {
        ...basePlan,
        nextDueDate: input.nextDueDate || undefined,
        scheduledTime: input.scheduledTime || undefined,
        standardProcedureSteps: input.standardProcedureSteps,
        lastExecutedMeter:
          input.frequencyUnit === 'HOURS' || input.frequencyUnit === 'CYCLES'
            ? targetMachine.operatingHours ?? 0
            : undefined,
      };

      const updatedMachine: Machine = {
        ...targetMachine,
        pmPlans: [newPlan, ...(targetMachine.pmPlans || [])],
        updatedAt: new Date().toISOString(),
      };

      const nextMachines = machinesRef.current.map((m) =>
        m.id === input.machineId ? updatedMachine : m
      );

      const auditEntry = createAuditLogEntry({
        action: 'MACHINE_UPDATED',
        targetCode: `${targetMachine.code} · ${newPlan.taskCode}`,
        summary: `Ajout gamme préventive EN 13306 « ${newPlan.title} » (${newPlan.taskCode}) sur ${newPlan.bomNodeTag}.`,
      });

      await syncData(nextMachines, recordsRef.current, [
        auditEntry,
        ...auditLogsRef.current,
      ]);

      return newPlan;
    },
    [syncData]
  );

  const completePmPlanOneTap = useCallback(
    async (
      machineId: string,
      pmPlanId: string,
      executionDateIso: string = new Date().toISOString().slice(0, 10)
    ): Promise<EngineeringRecord | null> => {
      const targetMachine = machinesRef.current.find((m) => m.id === machineId);
      if (!targetMachine) return null;
      const pmPlan = (targetMachine.pmPlans || []).find((p) => p.id === pmPlanId);
      if (!pmPlan) return null;

      const { updatedPlan, generatedRecord } = applyOneTapPmCompletion(
        targetMachine,
        pmPlan,
        executionDateIso,
        recordsRef.current
      );

      const updatedMachine: Machine = {
        ...targetMachine,
        pmPlans: (targetMachine.pmPlans || []).map((p) =>
          p.id === pmPlanId ? updatedPlan : p
        ),
        updatedAt: new Date().toISOString(),
      };

      const nextMachines = machinesRef.current.map((m) =>
        m.id === machineId ? updatedMachine : m
      );
      const nextRecords = [generatedRecord, ...recordsRef.current];

      const auditEntry = createAuditLogEntry({
        action: 'RECORD_CREATED',
        targetCode: `${targetMachine.code} · ${pmPlan.taskCode}`,
        summary: `Validation 1-clic PM « ${pmPlan.title} » → Rapport ${generatedRecord.refNumber} (prochaine échéance : ${updatedPlan.nextDueDate || 'calculée'}).`,
      });

      await syncData(nextMachines, nextRecords, [
        auditEntry,
        ...auditLogsRef.current,
      ]);

      return generatedRecord;
    },
    [syncData]
  );

  const updateMachineOperatingHours = useCallback(
    async (
      machineId: string,
      operatingHours: number,
      dailyOperatingHours?: number
    ): Promise<void> => {
      const targetMachine = machinesRef.current.find((m) => m.id === machineId);
      if (!targetMachine) return;
      const safeHours = Math.max(0, Math.round(operatingHours));
      const safeDaily =
        typeof dailyOperatingHours === 'number' && dailyOperatingHours > 0
          ? Math.min(24, Math.max(1, Math.round(dailyOperatingHours)))
          : targetMachine.dailyOperatingHours ?? 8;

      const updatedMachine: Machine = {
        ...targetMachine,
        operatingHours: safeHours,
        dailyOperatingHours: safeDaily,
        lastMeterUpdatedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const nextMachines = machinesRef.current.map((m) =>
        m.id === machineId ? updatedMachine : m
      );

      const auditEntry = createAuditLogEntry({
        action: 'MACHINE_UPDATED',
        targetCode: targetMachine.code,
        summary: `Relevé compteur horaire ${targetMachine.code} : ${safeHours}h (${safeDaily}h/jour).`,
      });

      await syncData(nextMachines, recordsRef.current, [
        auditEntry,
        ...auditLogsRef.current,
      ]);
    },
    [syncData]
  );

  const machineMap = useMemo(() => {
    const map = new Map<string, Machine>();
    for (const m of machines) {
      map.set(m.id, m);
    }
    return map;
  }, [machines]);

  return {
    machines,
    records,
    spareParts,
    auditLogs,
    machineMap,
    storageBackend,
    storageDiagnostics,
    isLoaded,
    refreshStorageDiagnostics,
    saveRecord,
    approveRecord,
    deleteRecord,
    saveMachine,
    deleteMachineWithRecords,
    installAssemblyTemplate,
    addSparePartToCatalogue,
    updateSparePartStock,
    addCustomPmPlanToMachine,
    completePmPlanOneTap,
    updateMachineOperatingHours,
    importData,
    restoreSeedData,
  };
}
