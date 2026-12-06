import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Eye,
  FileText,
  Lock,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  CriticalityClass,
  CustomField,
  EngineeringRecord,
  InterventionSubOrder,
  Machine,
  RcaRow,
  RECORD_STATUS_OPTIONS,
  RecordStatus,
  RecordType,
  SparePartCatalogueItem,
  SparePartDomainPrefix,
} from '../domain/types';
import {
  buildEngineeringRecord,
  createRevisionDraftFromApprovedRecord,
  createUniqueId,
  formatDateTimeFR,
  generateReportReference,
  validateRecordInput,
} from '../domain/ledgerLogic';
import {
  DEFAULT_TECHNICIAN,
  EDITOR_SECTION_LABELS,
  RECORD_STATUS_COLORS,
} from '../domain/recordMeta';
import {
  ISO_FAILURE_CAUSES,
  ISO_FAILURE_MODES,
  ISO_MAINTENANCE_ACTIONS,
} from '../domain/isoCatalog';
import { SelectOption } from './OneUISelect';
import { EditorMetaSection } from './EditorMetaSection';
import { EditorRcaSection } from './EditorRcaSection';
import { EditorHoldSubOrdersSection } from './EditorHoldSubOrdersSection';
import { EditorActionsSection } from './EditorActionsSection';
import { EditorCustomFieldsSection } from './EditorCustomFieldsSection';
import { A4ReportDocumentContent } from './A4ReportSheet';

const DRAFT_STORAGE_KEY = 'gmao_editor_autosave_draft_v2';

interface SavedDraftEnvelope {
  savedAt: string;
  type: RecordType;
  machineId: string;
  date: string;
  refNumber: string;
  title: string;
  status: RecordStatus;
  downtime: string;
  interventionDuration: string;
  technician: string;
  summary: string;
  rca: RcaRow[];
  actions: string;
  recommendations: string;
  safetyNote: string;
  customFields: CustomField[];
  subOrders?: InterventionSubOrder[];
}

interface EntryEditorProps {
  machines: Machine[];
  existingRecords: ReadonlyArray<EngineeringRecord>;
  spareParts: ReadonlyArray<SparePartCatalogueItem>;
  initialRecord?: EngineeringRecord | null;
  preselectedMachineId?: string | null;
  onSaveRecord: (record: EngineeringRecord, openPrintPreview?: boolean) => void;
  onAddSparePart: (draft: {
    domainPrefix: SparePartDomainPrefix;
    groupNoun: string;
    typeModifier: string;
    designationSpecs: string;
    oemStandard?: string;
    criticality?: CriticalityClass;
    linkedMachineTag?: string;
  }) => SparePartCatalogueItem;
  onCancel: () => void;
  onNavigateToMachines: () => void;
}

export const EntryEditor: React.FC<EntryEditorProps> = ({
  machines,
  existingRecords,
  spareParts,
  initialRecord,
  preselectedMachineId,
  onSaveRecord,
  onAddSparePart,
  onCancel,
  onNavigateToMachines,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [activeBaseRecord, setActiveBaseRecord] = useState<EngineeringRecord | null>(
    initialRecord || null
  );

  const [type, setType] = useState<RecordType>(initialRecord?.type || 'corrective');
  const [machineId, setMachineId] = useState<string>(
    initialRecord?.machineId || preselectedMachineId || (machines[0]?.id ?? '')
  );
  const [date, setDate] = useState<string>(initialRecord?.date || todayIso);
  const [refNumber, setRefNumber] = useState<string>(
    initialRecord?.refNumber ||
      generateReportReference(
        initialRecord?.type || 'corrective',
        initialRecord?.date || todayIso,
        existingRecords
      )
  );
  const [title, setTitle] = useState<string>(initialRecord?.title || '');
  const [status, setStatus] = useState<RecordStatus>(initialRecord?.status || 'Opérationnel');
  const [downtime, setDowntime] = useState<string>(initialRecord?.downtime || '');
  const [interventionDuration, setInterventionDuration] = useState<string>(
    initialRecord?.interventionDuration || ''
  );
  const [technician, setTechnician] = useState<string>(
    initialRecord?.technician || DEFAULT_TECHNICIAN
  );
  const [summary, setSummary] = useState<string>(initialRecord?.summary || '');
  const [rca, setRca] = useState<RcaRow[]>(
    initialRecord?.rca && initialRecord.rca.length > 0
      ? initialRecord.rca
      : [{ id: createUniqueId('rca'), comp: '', constat: '', impact: '' }]
  );
  const [actions, setActions] = useState<string>(initialRecord?.actions || '');
  const [recommendations, setRecommendations] = useState<string>(
    initialRecord?.recommendations || ''
  );
  const [safetyNote, setSafetyNote] = useState<string>(initialRecord?.safetyNote || '');
  const [customFields, setCustomFields] = useState<CustomField[]>(
    initialRecord?.customFields && initialRecord.customFields.length > 0
      ? initialRecord.customFields
      : []
  );
  const [subOrders, setSubOrders] = useState<InterventionSubOrder[]>(
    initialRecord?.subOrders && initialRecord.subOrders.length > 0
      ? initialRecord.subOrders
      : []
  );
  const [revision, setRevision] = useState<number>(initialRecord?.revision || 1);
  const [isApproved, setIsApproved] = useState<boolean>(Boolean(initialRecord?.isApproved));

  const [recoveredDraft, setRecoveredDraft] = useState<SavedDraftEnvelope | null>(null);
  const [draftSavedIndicator, setDraftSavedIndicator] = useState<string | null>(null);
  const skipAutosaveRef = useRef(false);

  const [openSections, setOpenSections] = useState({
    meta: true,
    rca: true,
    holds: Boolean(initialRecord?.subOrders && initialRecord.subOrders.length > 0),
    actions: true,
    custom: true,
  });
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showLiveA4Preview, setShowLiveA4Preview] = useState<boolean>(false);

  const machineSelectOptions = useMemo<SelectOption[]>(
    () =>
      machines.map((m) => ({
        value: m.id,
        badge: m.code,
        label: m.name,
        subtitle: m.family,
      })),
    [machines]
  );

  const statusSelectOptions = useMemo<SelectOption<RecordStatus>[]>(
    () =>
      RECORD_STATUS_OPTIONS.map((st) => ({
        value: st,
        label: st,
        dotColor: RECORD_STATUS_COLORS[st],
      })),
    []
  );

  // Check for an unsubmitted auto-saved draft on mount when creating a new entry
  useEffect(() => {
    if (initialRecord) {
      setRecoveredDraft(null);
      return;
    }
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as SavedDraftEnvelope;
      if (parsed && (parsed.title?.trim() || parsed.summary?.trim() || parsed.actions?.trim())) {
        setRecoveredDraft(parsed);
      }
    } catch {
      // Ignore malformed draft
    }
  }, [initialRecord]);

  // Continuous power-loss / browser-close protection: auto-save active draft to localStorage
  useEffect(() => {
    if (activeBaseRecord || skipAutosaveRef.current) return;
    const hasContent = Boolean(
      title.trim() ||
        summary.trim() ||
        actions.trim() ||
        safetyNote.trim() ||
        subOrders.length > 0
    );
    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      try {
        const payload: SavedDraftEnvelope = {
          savedAt: new Date().toISOString(),
          type,
          machineId,
          date,
          refNumber,
          title,
          status,
          downtime,
          interventionDuration,
          technician,
          summary,
          rca,
          actions,
          recommendations,
          safetyNote,
          customFields,
          subOrders,
        };
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
        setDraftSavedIndicator('Brouillon protégé localement');
      } catch {
        // Ignore storage error
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [
    activeBaseRecord,
    type,
    machineId,
    date,
    refNumber,
    title,
    status,
    downtime,
    interventionDuration,
    technician,
    summary,
    rca,
    actions,
    recommendations,
    safetyNote,
    customFields,
    subOrders,
  ]);

  useEffect(() => {
    setActiveBaseRecord(initialRecord || null);
    if (initialRecord) {
      setType(initialRecord.type);
      setMachineId(initialRecord.machineId);
      setDate(initialRecord.date);
      setRefNumber(initialRecord.refNumber);
      setTitle(initialRecord.title);
      setStatus(initialRecord.status);
      setDowntime(initialRecord.downtime || '');
      setInterventionDuration(initialRecord.interventionDuration || '');
      setTechnician(initialRecord.technician || DEFAULT_TECHNICIAN);
      setSummary(initialRecord.summary);
      setRca(
        initialRecord.rca && initialRecord.rca.length > 0
          ? initialRecord.rca
          : [{ id: createUniqueId('rca'), comp: '', constat: '', impact: '' }]
      );
      setActions(initialRecord.actions);
      setRecommendations(initialRecord.recommendations);
      setSafetyNote(initialRecord.safetyNote || '');
      setCustomFields(initialRecord.customFields || []);
      setSubOrders(initialRecord.subOrders || []);
      if (initialRecord.subOrders && initialRecord.subOrders.length > 0) {
        setOpenSections((prev) => ({ ...prev, holds: true }));
      }
      setRevision(initialRecord.revision || 1);
      setIsApproved(Boolean(initialRecord.isApproved));
      setValidationError(null);
    } else if (preselectedMachineId) {
      setMachineId(preselectedMachineId);
    }
  }, [initialRecord, preselectedMachineId]);

  const handleRestoreDraft = () => {
    if (!recoveredDraft) return;
    setType(recoveredDraft.type || 'corrective');
    if (
      recoveredDraft.machineId &&
      machines.some((m) => m.id === recoveredDraft.machineId)
    ) {
      setMachineId(recoveredDraft.machineId);
    }
    setDate(recoveredDraft.date || todayIso);
    setRefNumber(
      recoveredDraft.refNumber ||
        generateReportReference(recoveredDraft.type || 'corrective', todayIso, existingRecords)
    );
    setTitle(recoveredDraft.title || '');
    setStatus(recoveredDraft.status || 'Opérationnel');
    setDowntime(recoveredDraft.downtime || '');
    setInterventionDuration(recoveredDraft.interventionDuration || '');
    setTechnician(recoveredDraft.technician || DEFAULT_TECHNICIAN);
    setSummary(recoveredDraft.summary || '');
    setRca(
      Array.isArray(recoveredDraft.rca) && recoveredDraft.rca.length > 0
        ? recoveredDraft.rca
        : [{ id: createUniqueId('rca'), comp: '', constat: '', impact: '' }]
    );
    setActions(recoveredDraft.actions || '');
    setRecommendations(recoveredDraft.recommendations || '');
    setSafetyNote(recoveredDraft.safetyNote || '');
    setCustomFields(Array.isArray(recoveredDraft.customFields) ? recoveredDraft.customFields : []);
    setSubOrders(Array.isArray(recoveredDraft.subOrders) ? recoveredDraft.subOrders : []);
    if (Array.isArray(recoveredDraft.subOrders) && recoveredDraft.subOrders.length > 0) {
      setOpenSections((prev) => ({ ...prev, holds: true }));
    }
    setRecoveredDraft(null);
  };

  const handleDiscardDraft = () => {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setRecoveredDraft(null);
  };

  const handleCreateNewRevisionFromLocked = () => {
    if (!activeBaseRecord) return;
    const revDraft = createRevisionDraftFromApprovedRecord(activeBaseRecord);
    setActiveBaseRecord(revDraft);
    setRevision(revDraft.revision || 2);
    setIsApproved(false);
  };

  const handleTypeChange = (newType: RecordType) => {
    setType(newType);
    if (!activeBaseRecord) {
      setRefNumber(generateReportReference(newType, date, existingRecords));
      if (newType === 'note' && status === 'Opérationnel') {
        setStatus('Référence Technique');
      } else if (newType !== 'note' && status === 'Référence Technique') {
        setStatus('Opérationnel');
      }
    }
  };

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleReset = () => {
    const defaultType: RecordType = 'corrective';
    setType(defaultType);
    setMachineId(preselectedMachineId || (machines[0]?.id ?? ''));
    setDate(todayIso);
    setRefNumber(generateReportReference(defaultType, todayIso, existingRecords));
    setTitle('');
    setStatus('Opérationnel');
    setDowntime('');
    setInterventionDuration('');
    setTechnician(DEFAULT_TECHNICIAN);
    setSummary('');
    setRca([{ id: createUniqueId('rca'), comp: '', constat: '', impact: '' }]);
    setActions('');
    setRecommendations('');
    setSafetyNote('');
    setCustomFields([]);
    setSubOrders([]);
    setRevision(1);
    setIsApproved(false);
    setValidationError(null);
    setDraftSavedIndicator(null);
    handleDiscardDraft();
  };

  const selectedMachine = useMemo(
    () => machines.find((m) => m.id === machineId),
    [machines, machineId]
  );

  // 1-Click Professional Engineering Report Synthesis from structured ISO 14224 RCA & eCl@ss Spare Parts
  const handleSynthesizeReportFromIsoRca = () => {
    const mCode = selectedMachine?.code || 'ÉQUIPEMENT';
    const mName = selectedMachine?.name || 'Machine';
    const validRca = rca.filter(
      (r) =>
        r.comp.trim() ||
        r.bomNodeTag ||
        r.failureModeCode ||
        r.failureCauseCode ||
        r.maintenanceActionCode
    );

    if (validRca.length === 0) {
      setValidationError(
        'Renseignez au moins une ligne de diagnostic RCA ISO 14224 (Organe, Mode ou Cause) pour générer la synthèse technique automatique.'
      );
      return;
    }

    setValidationError(null);
    const firstRow = validRca[0];
    const firstMode = ISO_FAILURE_MODES.find((m) => m.code === firstRow.failureModeCode);

    if (!title.trim()) {
      const compLabel = firstRow.comp || firstRow.bomNodeTag || mCode;
      const modeLabel = firstMode ? firstMode.label.split('(')[0].trim() : 'Intervention curative';
      setTitle(`${modeLabel} sur ${compLabel} (${mCode})`);
    }

    const summaryLines: string[] = [];
    const actionBullets: string[] = [
      `• Consignation de sécurité LOTO de l’équipement ${mCode} (${mName}) et vérification d’absence d’énergie résiduelle (VAT / purge).`,
    ];
    const recoBullets: string[] = [];

    validRca.forEach((row, idx) => {
      const mode = ISO_FAILURE_MODES.find((m) => m.code === row.failureModeCode);
      const cause = ISO_FAILURE_CAUSES.find((c) => c.code === row.failureCauseCode);
      const act = ISO_MAINTENANCE_ACTIONS.find((a) => a.code === row.maintenanceActionCode);
      const part = row.sparePartSku
        ? spareParts.find((sp) => sp.sku === row.sparePartSku)
        : undefined;

      const compText = row.comp.trim() || row.bomNodeTag || `Organe #${idx + 1}`;
      const tagText = row.bomNodeTag ? ` [Tag IEC 81346 : ${row.bomNodeTag}]` : '';
      const modeText = mode ? `${mode.label}` : row.impact || 'défaillance fonctionnelle';
      const causeText = cause ? `${cause.label}` : row.constat || 'sollicitation en service';

      summaryLines.push(
        `Diagnostic #${idx + 1} — ${compText}${tagText} : Constat de « ${modeText} » imputable à « ${causeText} »${
          row.constat ? ` (${row.constat})` : ''
        }.`
      );

      const actText = act ? act.label : 'Remise en conformité technique';
      const skuText = part
        ? ` avec remplacement par pièce certifiée SKU ${part.sku} (${part.shortDescription}) ×${
            row.sparePartQty || 1
          }`
        : row.sparePartSku
        ? ` (SKU ${row.sparePartSku} ×${row.sparePartQty || 1})`
        : '';

      actionBullets.push(`• [${row.bomNodeTag || mCode}] ${actText} sur ${compText}${skuText}.`);

      if (row.bomNodeTag) {
        recoBullets.push(
          `• Intégrer un contrôle préventif EN 13306 (INS / MON) sur l’assemblage ${row.bomNodeTag} (${compText}) pour prévenir toute récurrence du mode ${
            row.failureModeCode || 'observé'
          }.`
        );
      }
    });

    actionBullets.push(
      `• Essais fonctionnels à vide puis en charge nominale sur ${mCode} : paramètres conformes aux tolérances constructeur.`
    );

    setSummary(
      `Intervention technique sur ${mName} (${mCode}) suite à un arrêt de ${
        downtime || 'production'
      }. ${summaryLines.join(' ')}`
    );
    setActions(actionBullets.join('\n'));
    if (!recommendations.trim() && recoBullets.length > 0) {
      setRecommendations(recoBullets.join('\n'));
    }
    if (!safetyNote.trim()) {
      setSafetyNote(
        `Consignation LOTO nominative appliquée sur ${mCode} + Vérification d’Absence de Tension (VAT) avant intervention.`
      );
    }
    setDraftSavedIndicator('Synthèse ingénieur ISO 14224 générée');
  };

  const liveDraftRecord = useMemo<EngineeringRecord>(
    () =>
      buildEngineeringRecord(
        {
          id: activeBaseRecord?.id || 'preview_draft',
          refNumber,
          machineId,
          type,
          date,
          title: title || 'Aperçu du Rapport Technique en Cours de Rédaction',
          status,
          downtime,
          interventionDuration,
          technician,
          summary,
          rca,
          actions,
          recommendations,
          safetyNote,
          customFields,
          subOrders,
          revision,
          isApproved,
          approvedAt: activeBaseRecord?.approvedAt,
          approvedBy: activeBaseRecord?.approvedBy,
          createdAt: activeBaseRecord?.createdAt,
        },
        existingRecords
      ),
    [
      activeBaseRecord,
      refNumber,
      machineId,
      type,
      date,
      title,
      status,
      downtime,
      interventionDuration,
      technician,
      summary,
      rca,
      actions,
      recommendations,
      safetyNote,
      customFields,
      subOrders,
      revision,
      isApproved,
      existingRecords,
    ]
  );

  const submitRecord = (openPrintPreview: boolean) => {
    setValidationError(null);

    const check = validateRecordInput({ machineId, date, title, type, status }, machines);
    if (!check.valid) {
      setValidationError(check.error);
      return;
    }

    skipAutosaveRef.current = true;
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }

    const recordObj = buildEngineeringRecord(
      {
        id: activeBaseRecord?.id || undefined,
        refNumber,
        machineId,
        type,
        date,
        title,
        status,
        downtime,
        interventionDuration,
        technician,
        summary,
        rca,
        actions,
        recommendations,
        safetyNote,
        customFields,
        subOrders,
        revision,
        isApproved,
        approvedAt: activeBaseRecord?.approvedAt,
        approvedBy: activeBaseRecord?.approvedBy,
        createdAt: activeBaseRecord?.createdAt,
      },
      existingRecords
    );

    onSaveRecord(recordObj, openPrintPreview);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitRecord(false);
  };

  if (machines.length === 0) {
    return (
      <div className="bg-white border border-slate-900/[0.06] rounded-[24px] p-6 text-center max-w-xl mx-auto my-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <Wrench className="w-8 h-8 text-[#0369A1] mx-auto mb-3" />
        <h2 className="text-base font-bold text-slate-900">
          Aucune machine enregistrée dans le parc
        </h2>
        <p className="text-xs text-slate-600 mt-1 mb-4">
          Ajoutez d’abord un équipement (ex: ELV-06, PRM-11) pour pouvoir lui rattacher un rapport
          d’intervention, une maintenance préventive ou une note technique.
        </p>
        <button
          type="button"
          onClick={onNavigateToMachines}
          className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#0369A1] text-white text-xs font-bold hover:bg-[#0284C7] active:scale-[0.98] transition-all cursor-pointer"
        >
          Aller au Parc Machines
        </button>
      </div>
    );
  }

  // Immutable Read-Only Guard when an Approved record is opened in Editor
  if (activeBaseRecord?.isApproved) {
    return (
      <div className="bg-white border border-emerald-200 rounded-[26px] p-6 max-w-2xl mx-auto my-4 shadow-sm space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-[#047857] flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#047857]">
              Rapport Approuvé — Lecture Seule (Rév. {activeBaseRecord.revision || 1})
            </span>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
              {activeBaseRecord.refNumber} — {activeBaseRecord.title}
            </h2>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Ce rapport technique a été officiellement validé et verrouillé le{' '}
              <strong className="font-mono">{formatDateTimeFR(activeBaseRecord.approvedAt)}</strong>{' '}
              par <strong>{activeBaseRecord.approvedBy || activeBaseRecord.technician}</strong>.
              Conformément aux exigences d’intégrité GMAO, un enregistrement approuvé ne peut pas
              être écrasé sans traçabilité.
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-full bg-[#F2F4F7] hover:bg-slate-200/70 text-slate-700 text-xs font-bold cursor-pointer"
          >
            Retour au Journal
          </button>
          <button
            type="button"
            onClick={handleCreateNewRevisionFromLocked}
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#0369A1] hover:bg-[#0284C7] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Créer une Révision (Rév. {(activeBaseRecord.revision || 1) + 1})</span>
          </button>
        </div>
      </div>
    );
  }

  const labels = EDITOR_SECTION_LABELS[type];

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pb-8">
      {recoveredDraft && !activeBaseRecord && (
        <div
          role="region"
          aria-label="Récupération de brouillon automatique"
          className="rounded-[24px] border border-sky-200 bg-sky-50/90 p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <FileText className="w-4 h-4 text-[#0369A1] shrink-0 mt-0.5" />
            <div className="text-xs">
              <div className="font-bold text-slate-900">
                Brouillon non enregistré détecté ({formatDateTimeFR(recoveredDraft.savedAt)})
              </div>
              <p className="text-slate-600 mt-0.5">
                « {recoveredDraft.title || recoveredDraft.summary.slice(0, 48) || 'Saisie en cours'} »
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreDraft}
              className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-[#0369A1] text-white text-xs font-bold hover:bg-[#0284C7] cursor-pointer"
            >
              Restaurer le brouillon
            </button>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="min-h-[40px] px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
            >
              Ignorer
            </button>
          </div>
        </div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, delay: 0, ease: [0.22, 1, 0.36, 1] }}
        className="bg-white border border-slate-900/[0.06] rounded-[24px] p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3.5 mb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              {activeBaseRecord
                ? `Modifier l’Entrée — ${activeBaseRecord.refNumber} (Rév. ${revision})`
                : 'Nouvelle Entrée d’Ingénierie'}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
              <span>Saisie terrain mobile &amp; export rapport officiel A4</span>
              {draftSavedIndicator && !activeBaseRecord && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#047857]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{draftSavedIndicator}</span>
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {type === 'corrective' && (
              <button
                type="button"
                onClick={handleSynthesizeReportFromIsoRca}
                className="min-h-[42px] px-3.5 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[#B45309] text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                title="Générer automatiquement le Résumé Exécutif, les Actions et Recommandations à partir de la matrice RCA ISO 14224"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Synthèse Auto ISO 14224</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowLiveA4Preview((prev) => !prev)}
              className={`min-h-[42px] px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                showLiveA4Preview
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-sky-50 hover:bg-sky-100 text-[#0369A1] border-sky-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showLiveA4Preview ? 'Masquer Aperçu A4' : 'Aperçu A4 en Direct'}</span>
            </button>
            <button
              type="button"
              onClick={() => submitRecord(true)}
              className="min-h-[42px] px-4 py-1.5 rounded-full bg-[#047857] hover:bg-emerald-700 active:scale-[0.97] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Enregistrer &amp; PDF A4</span>
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-4 py-1.5 rounded-full bg-[#0369A1] hover:bg-[#0284C7] active:scale-[0.97] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Enregistrer</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label="Réinitialiser le formulaire"
              className="min-h-[42px] px-3.5 py-1.5 rounded-full bg-[#F2F4F7] text-slate-700 text-xs font-semibold hover:bg-slate-200/70 active:scale-[0.97] inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Réinitialiser</span>
            </button>
            {activeBaseRecord && (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[42px] px-3.5 py-1.5 rounded-full bg-[#F2F4F7] text-slate-700 text-xs font-semibold hover:bg-slate-200/70 transition-all cursor-pointer"
              >
                Annuler
              </button>
            )}
          </div>
        </div>

        {showLiveA4Preview && (
          <div className="mb-5 rounded-2xl border-2 border-[#0369A1]/30 bg-slate-100/90 p-3 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-extrabold px-2.5 py-0.5 rounded bg-[#0F172A] text-white">
                  APERÇU A4 EN DIRECT (TEMPS RÉEL)
                </span>
                <span className="text-xs text-slate-600 font-medium">
                  Simulation exacte de la feuille A4 officielle pendant votre saisie.
                </span>
              </div>
              <button
                type="button"
                onClick={() => submitRecord(true)}
                className="min-h-[36px] px-3.5 py-1 rounded-lg bg-[#0369A1] hover:bg-[#0284C7] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Valider &amp; Ouvrir PDF A4 Officiel</span>
              </button>
            </div>
            <div className="max-w-[210mm] mx-auto bg-white rounded-lg shadow-xl border border-slate-300 overflow-hidden">
              <A4ReportDocumentContent
                record={liveDraftRecord}
                machine={selectedMachine}
                spareParts={spareParts}
              />
            </div>
          </div>
        )}

        {validationError && (
          <div
            role="alert"
            className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-[#BE123C] flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        <div className="mb-4">
          <span className="block text-xs font-bold text-slate-700 mb-2">
            Catégorie d’Entrée Technique
          </span>
          <div
            className="grid grid-cols-3 gap-1.5 p-1.5 bg-[#F2F4F7] rounded-2xl"
            role="group"
            aria-label="Type d'entrée technique"
          >
            <button
              type="button"
              onClick={() => handleTypeChange('corrective')}
              className={`min-h-[48px] px-2 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 transition-all cursor-pointer ${
                type === 'corrective'
                  ? 'bg-white text-[#BE123C] shadow-xs border border-rose-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Wrench className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Corrective</span>
              <span className="hidden sm:inline">Intervention / Corrective</span>
            </button>

            <button
              type="button"
              onClick={() => handleTypeChange('preventive')}
              className={`min-h-[48px] px-2 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 transition-all cursor-pointer ${
                type === 'preventive'
                  ? 'bg-white text-[#047857] shadow-xs border border-emerald-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Préventive</span>
              <span className="hidden sm:inline">Maintenance Préventive</span>
            </button>

            <button
              type="button"
              onClick={() => handleTypeChange('note')}
              className={`min-h-[48px] px-2 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 transition-all cursor-pointer ${
                type === 'note'
                  ? 'bg-white text-[#B45309] shadow-xs border border-amber-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Note / Astuce</span>
              <span className="hidden sm:inline">Note Technique / Astuce</span>
            </button>
          </div>
        </div>

        <EditorMetaSection
          isOpen={openSections.meta}
          onToggle={() => toggleSection('meta')}
          machineId={machineId}
          onChangeMachineId={setMachineId}
          machineOptions={machineSelectOptions}
          machinesCount={machines.length}
          date={date}
          onChangeDate={setDate}
          refNumber={refNumber}
          onChangeRefNumber={setRefNumber}
          title={title}
          onChangeTitle={setTitle}
          status={status}
          onChangeStatus={setStatus}
          statusOptions={statusSelectOptions}
          downtime={downtime}
          onChangeDowntime={setDowntime}
          interventionDuration={interventionDuration}
          onChangeInterventionDuration={setInterventionDuration}
          technician={technician}
          onChangeTechnician={setTechnician}
          summary={summary}
          onChangeSummary={setSummary}
          summaryLabel={labels.summaryLabel}
          summaryPlaceholder={labels.summaryPlaceholder}
          revision={revision}
        />
      </motion.div>

      {type === 'corrective' && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        >
          <EditorRcaSection
            rca={rca}
            machine={machines.find((m) => m.id === machineId)}
            spareParts={spareParts}
            isOpen={openSections.rca}
            onToggle={() => toggleSection('rca')}
            onAddRow={() => {
              const currentM = machines.find((m) => m.id === machineId);
              const defaultNode = currentM?.bomNodes?.[0];
              setRca((prev) => [
                ...prev,
                {
                  id: createUniqueId('rca'),
                  subSystem: defaultNode?.subSystem || 'SYS-PWR',
                  bomNodeTag: defaultNode?.tag,
                  comp: '',
                  constat: '',
                  impact: '',
                },
              ]);
            }}
            onPatchRow={(id, patch) =>
              setRca((prev) =>
                prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
              )
            }
            onRemoveRow={(id) => setRca((prev) => prev.filter((row) => row.id !== id))}
            onAddSparePart={onAddSparePart}
          />
        </motion.div>
      )}

      {(type === 'corrective' || type === 'preventive') && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        >
          <EditorHoldSubOrdersSection
            subOrders={subOrders}
            onChangeSubOrders={setSubOrders}
            machine={selectedMachine}
            spareParts={spareParts}
            date={date}
            downtime={downtime}
            interventionDuration={interventionDuration}
            status={status}
            onSyncTotalDowntime={setDowntime}
            onChangeRecordStatus={setStatus}
            isOpen={openSections.holds}
            onToggle={() => toggleSection('holds')}
          />
        </motion.div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
      >
        <EditorActionsSection
          type={type}
          isOpen={openSections.actions}
          onToggle={() => toggleSection('actions')}
          actions={actions}
          onChangeActions={setActions}
          recommendations={recommendations}
          onChangeRecommendations={setRecommendations}
          safetyNote={safetyNote}
          onChangeSafetyNote={setSafetyNote}
          isApproved={isApproved}
          onChangeIsApproved={setIsApproved}
          actionsLabel={labels.actionsLabel}
          actionsPlaceholder={labels.actionsPlaceholder}
          recoLabel={labels.recoLabel}
          recoPlaceholder={labels.recoPlaceholder}
        />
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
      >
        <EditorCustomFieldsSection
          customFields={customFields}
          isOpen={openSections.custom}
          onToggle={() => toggleSection('custom')}
          onAddField={(presetLabel = '', presetValue = '') =>
            setCustomFields((prev) => [
              ...prev,
              { id: createUniqueId('cf'), label: presetLabel, value: presetValue },
            ])
          }
          onUpdateField={(id, field, val) =>
            setCustomFields((prev) =>
              prev.map((cf) => (cf.id === id ? { ...cf, [field]: val } : cf))
            )
          }
          onRemoveField={(id) => setCustomFields((prev) => prev.filter((cf) => cf.id !== id))}
        />
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-1"
      >
        <button
          type="button"
          onClick={() => submitRecord(true)}
          className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-full bg-[#047857] hover:bg-emerald-700 active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Enregistrer &amp; Générer Rapport PDF A4</span>
        </button>
        <button
          type="submit"
          className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-full bg-[#0369A1] hover:bg-[#0284C7] active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>
            {activeBaseRecord
              ? `Enregistrer les modifications (Rév. ${revision})`
              : 'Enregistrer dans le Carnet GMAO'}
          </span>
        </button>
      </motion.div>
    </form>
  );
};
