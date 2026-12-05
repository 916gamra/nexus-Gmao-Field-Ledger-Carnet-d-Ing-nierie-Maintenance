import React, { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ClipboardList, FilePlus2, X } from 'lucide-react';
import {
  EngineeringRecord,
  RECORD_STATUS_OPTIONS,
  RecordFilterCriteria,
  RecordStatus,
  RecordType,
} from './domain/types';
import { SEED_RECORDS } from './domain/seedData';
import {
  filterAndSortRecords,
  generateReportReference,
  getAvailableMonthsFromRecords,
} from './domain/ledgerLogic';
import { RECORD_STATUS_COLORS, RECORD_TYPE_META } from './domain/recordMeta';
import { useOnlineStatus, usePWAInstall } from './pwa/usePWAInstall';
import { useLedgerStore } from './hooks/useLedgerStore';
import { useThemeMode } from './hooks/useThemeMode';
import { useToast } from './hooks/useToast';
import { downloadLedgerBackupJson } from './utils/fileTransfer';
import { AppHeader, ActiveTab } from './components/AppHeader';
import { MobileBottomNav } from './components/MobileBottomNav';
import { JournalFiltersCard } from './components/JournalFiltersCard';
import { MobileFilterSheet } from './components/MobileFilterSheet';
import { DeleteConfirmModal, DeleteTarget } from './components/DeleteConfirmModal';
import { DashboardView } from './components/DashboardView';
import { MonthlyArchiveList } from './components/MonthlyArchiveList';
import { SplashScreen } from './components/SplashScreen';
import { SelectOption } from './components/OneUISelect';
import { PWAUpdatePrompt } from './pwa/PWAUpdatePrompt';

const EntryEditor = lazy(() =>
  import('./components/EntryEditor').then((m) => ({ default: m.EntryEditor }))
);
const MachineRegistryView = lazy(() =>
  import('./components/MachineRegistryView').then((m) => ({
    default: m.MachineRegistryView,
  }))
);
const ComponentsCatalogView = lazy(() =>
  import('./components/ComponentsCatalogView').then((m) => ({
    default: m.ComponentsCatalogView,
  }))
);
const SparePartsCatalogView = lazy(() =>
  import('./components/SparePartsCatalogView').then((m) => ({
    default: m.SparePartsCatalogView,
  }))
);
const PreventiveCatalogView = lazy(() =>
  import('./components/PreventiveCatalogView').then((m) => ({
    default: m.PreventiveCatalogView,
  }))
);
const BackupView = lazy(() =>
  import('./components/BackupView').then((m) => ({ default: m.BackupView }))
);
const A4ReportSheet = lazy(() =>
  import('./components/A4ReportSheet').then((m) => ({ default: m.A4ReportSheet }))
);

const INITIAL_FILTERS: RecordFilterCriteria = {
  machineId: 'ALL',
  family: 'ALL',
  type: 'ALL',
  status: 'ALL',
  month: 'ALL',
  searchQuery: '',
};

function getInitialTabFromUrl(): ActiveTab {
  if (typeof window === 'undefined') return 'dashboard';
  const params = new URLSearchParams(window.location.search);
  const tab = params.get('tab');
  if (
    tab === 'dashboard' ||
    tab === 'journal' ||
    tab === 'editor' ||
    tab === 'machines' ||
    tab === 'components' ||
    tab === 'spares' ||
    tab === 'preventive' ||
    tab === 'backup'
  ) {
    return tab;
  }
  return 'dashboard';
}

const TabLoadingFallback: React.FC = () => (
  <div className="bg-white/80 border border-slate-900/[0.06] rounded-[26px] p-8 flex items-center justify-center gap-3 text-xs font-semibold text-slate-500">
    <span className="w-4 h-4 rounded-full border-2 border-[#0369A1]/25 border-t-[#0369A1] animate-spin" />
    <span>Chargement du module...</span>
  </div>
);

export default function App() {
  const {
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
    importData,
    restoreSeedData,
  } = useLedgerStore();

  const { theme, toggleTheme } = useThemeMode();
  const { toastMessage, showToast, clearToast } = useToast(3500);
  const isOnline = useOnlineStatus();
  const { isInstalled } = usePWAInstall();

  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>(getInitialTabFromUrl);
  const [activeDossierMachineId, setActiveDossierMachineId] = useState<string | null>(null);
  const [isMobileFilterSheetOpen, setIsMobileFilterSheetOpen] = useState(false);

  const [editingRecord, setEditingRecord] = useState<EngineeringRecord | null>(null);
  const [preselectedMachineId, setPreselectedMachineId] = useState<string | null>(null);

  const [printRecord, setPrintRecord] = useState<EngineeringRecord | null>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const [filterCriteria, setFilterCriteria] = useState<RecordFilterCriteria>(INITIAL_FILTERS);

  const resetFilters = useCallback(() => {
    setFilterCriteria(INITIAL_FILTERS);
  }, []);

  const filteredRecords = useMemo(
    () => filterAndSortRecords(records, machines, filterCriteria),
    [records, machines, filterCriteria]
  );

  const availableMonths = useMemo(
    () => getAvailableMonthsFromRecords(records),
    [records]
  );

  const monthFilterOptions = useMemo<SelectOption[]>(
    () => [
      { value: 'ALL', label: `Tous les mois (${records.length})` },
      ...availableMonths.map((m) => ({
        value: m.value,
        badge: m.value,
        label: `${m.label} (${m.count})`,
      })),
    ],
    [availableMonths, records.length]
  );

  const distinctFamilies = useMemo(
    () => Array.from(new Set(machines.map((m) => m.family))).sort(),
    [machines]
  );

  const machineFilterOptions = useMemo<SelectOption[]>(
    () => [
      { value: 'ALL', label: `Toutes les machines (${machines.length})` },
      ...machines.map((m) => ({
        value: m.id,
        badge: m.code,
        label: m.name,
        subtitle: m.family,
      })),
    ],
    [machines]
  );

  const familyFilterOptions = useMemo<SelectOption[]>(
    () => [
      { value: 'ALL', label: `Toutes les familles (${distinctFamilies.length})` },
      ...distinctFamilies.map((fam) => ({ value: fam, label: fam })),
    ],
    [distinctFamilies]
  );

  const statusFilterOptions = useMemo<SelectOption<'ALL' | RecordStatus>[]>(
    () => [
      { value: 'ALL', label: 'Tous les statuts' },
      ...RECORD_STATUS_OPTIONS.map((st) => ({
        value: st,
        label: st,
        dotColor: RECORD_STATUS_COLORS[st],
      })),
    ],
    []
  );

  const typeFilterOptions = useMemo<SelectOption<'ALL' | RecordType>[]>(
    () => [
      { value: 'ALL', label: 'Tous les types (3)' },
      ...(['corrective', 'preventive', 'note'] as const).map((t) => ({
        value: t,
        label: RECORD_TYPE_META[t].label,
        dotColor: RECORD_TYPE_META[t].dotColor,
      })),
    ],
    []
  );

  const { correctiveCount, preventiveCount, noteCount } = useMemo(() => {
    let corrective = 0;
    let preventive = 0;
    let note = 0;
    for (const r of records) {
      if (r.type === 'corrective') corrective++;
      else if (r.type === 'preventive') preventive++;
      else if (r.type === 'note') note++;
    }
    return { correctiveCount: corrective, preventiveCount: preventive, noteCount: note };
  }, [records]);

  const activeAdvancedFilterCount =
    (filterCriteria.machineId !== 'ALL' ? 1 : 0) +
    (filterCriteria.family !== 'ALL' ? 1 : 0) +
    (filterCriteria.status !== 'ALL' ? 1 : 0) +
    (filterCriteria.month && filterCriteria.month !== 'ALL' ? 1 : 0);

  const handleOpenArchiveMonth = useCallback((monthKey: string) => {
    setFilterCriteria((prev) => ({
      ...prev,
      month: monthKey,
    }));
    setActiveTab('journal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenArchiveByType = useCallback(
    (type: 'ALL' | 'corrective' | 'preventive' | 'note') => {
      setFilterCriteria({
        ...INITIAL_FILTERS,
        type,
      });
      setActiveTab('journal');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleOpenNewEditor = useCallback((forMachineId: string | null = null) => {
    setEditingRecord(null);
    setPreselectedMachineId(forMachineId);
    setActiveTab('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleEditRecord = useCallback((record: EngineeringRecord) => {
    setEditingRecord(record);
    setPreselectedMachineId(record.machineId);
    setActiveTab('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleDuplicateRecord = useCallback(
    (record: EngineeringRecord) => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const duplicated: EngineeringRecord = {
        ...record,
        id: '',
        refNumber: generateReportReference(record.type, todayIso, records),
        date: todayIso,
        title: `${record.title} (Copie)`,
        revision: 1,
        isApproved: false,
        approvedAt: undefined,
        approvedBy: undefined,
      };
      setEditingRecord(duplicated);
      setPreselectedMachineId(record.machineId);
      setActiveTab('editor');
      showToast('Entrée dupliquée dans l’éditeur.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [records, showToast]
  );

  const handleApproveRecord = useCallback(
    async (recordId: string) => {
      await approveRecord(recordId);
      showToast('Rapport approuvé et verrouillé (Lecture seule).');
    },
    [approveRecord, showToast]
  );

  const handleSaveRecord = useCallback(
    async (savedRecord: EngineeringRecord, openPrintPreview = false) => {
      const existed = await saveRecord(savedRecord);
      setEditingRecord(null);
      setPrintRecord(savedRecord);

      if (activeDossierMachineId === savedRecord.machineId) {
        setActiveTab('machines');
      } else {
        setActiveTab('journal');
      }
      if (openPrintPreview) {
        setIsPrintModalOpen(true);
      }
      showToast(
        existed
          ? `Rapport « ${savedRecord.refNumber} » mis à jour.`
          : `Nouveau rapport « ${savedRecord.refNumber} » enregistré.`
      );
    },
    [activeDossierMachineId, saveRecord, showToast]
  );

  const handleSaveMachine = useCallback(
    async (savedMachine: Parameters<typeof saveMachine>[0]) => {
      const existed = await saveMachine(savedMachine);
      showToast(
        existed
          ? `Machine ${savedMachine.code} mise à jour.`
          : `Machine ${savedMachine.code} ajoutée au parc.`
      );
    },
    [saveMachine, showToast]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'record') {
      await deleteRecord(deleteTarget.record.id);
      if (printRecord?.id === deleteTarget.record.id) {
        setPrintRecord(null);
      }
      showToast(`Entrée « ${deleteTarget.record.title} » supprimée.`);
    } else {
      if (activeDossierMachineId === deleteTarget.machine.id) {
        setActiveDossierMachineId(null);
      }
      if (printRecord?.machineId === deleteTarget.machine.id) {
        setPrintRecord(null);
      }
      await deleteMachineWithRecords(deleteTarget.machine.id);
      showToast(`Machine ${deleteTarget.machine.code} et ses entrées supprimées.`);
    }
    setDeleteTarget(null);
  }, [
    activeDossierMachineId,
    deleteMachineWithRecords,
    deleteRecord,
    deleteTarget,
    printRecord,
    showToast,
  ]);

  const handleOpenPrintModal = useCallback((record: EngineeringRecord) => {
    setPrintRecord(record);
    setIsPrintModalOpen(true);
  }, []);

  const handleOpenMachineDossier = useCallback((machineId: string) => {
    setActiveDossierMachineId(machineId);
    setActiveTab('machines');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleRestoreSeed = useCallback(async () => {
    await restoreSeedData();
    resetFilters();
    showToast('Données de démonstration restaurées.');
  }, [resetFilters, restoreSeedData, showToast]);

  const handleQuickExportHeader = useCallback(() => {
    downloadLedgerBackupJson(machines, records, auditLogs, spareParts);
    showToast('Sauvegarde JSON v2.2 exportée (BOM, fiches & SKUs).');
  }, [auditLogs, machines, records, spareParts, showToast]);

  const handleExecutePmPlan = useCallback(
    (m: (typeof machines)[number], pm: NonNullable<(typeof machines)[number]['pmPlans']>[number]) => {
      const nowIso = new Date().toISOString();
      const todayIso = nowIso.slice(0, 10);
      const pmDraft: EngineeringRecord = {
        id: '',
        refNumber: generateReportReference('preventive', todayIso, records),
        machineId: m.id,
        type: 'preventive',
        date: todayIso,
        title: `[${pm.taskCode}] ${pm.title}`,
        status: 'Opérationnel',
        downtime: pm.machineCondition === 'SHUTDOWN' ? '0h 45min (Arrêt PM)' : '0h 00min',
        interventionDuration: '0h 45min',
        technician: 'Youssef — Ingénieur Maintenance',
        summary: `Exécution de la gamme préventive héritée ${pm.taskCode} (${pm.isoActivity} · ${pm.strategy === 'CBM' ? 'Conditionnel CBM' : 'Systématique'}) sur l’assemblage IEC 81346 ${pm.bomNodeTag}.`,
        rca: [],
        actions: `• Exécution gamme ${pm.taskCode} sur ${pm.bomNodeTag}.\n• Critère d’acceptation ISO 14224 vérifié : ${pm.acceptanceCriteria}`,
        recommendations: `Prochaine échéance : dans ${pm.frequencyValue} ${pm.frequencyUnit === 'DAYS' ? 'jours' : pm.frequencyUnit === 'HOURS' ? 'heures' : 'cycles'}.`,
        safetyNote:
          pm.machineCondition === 'SHUTDOWN'
            ? `Machine consignée à l’arrêt (LOTO) pour exécution gamme ${pm.taskCode}.`
            : `Contrôle métrologique en marche selon gamme ${pm.taskCode}.`,
        customFields: [
          { id: 'cf_pm_tag', label: 'Tag Assemblage IEC 81346', value: pm.bomNodeTag },
          { id: 'cf_pm_crit', label: 'Critère d’acceptation', value: pm.acceptanceCriteria },
        ],
        revision: 1,
        isApproved: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setEditingRecord(pmDraft);
      setPreselectedMachineId(m.id);
      setActiveTab('editor');
      showToast(`Gamme ${pm.taskCode} chargée dans l’éditeur.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [records, showToast]
  );

  const { componentsCount, pmPlansCount } = useMemo(() => {
    let comps = 0;
    let pms = 0;
    for (const m of machines) {
      comps += (m.bomNodes || []).length;
      pms += (m.pmPlans || []).length;
    }
    return { componentsCount: comps, pmPlansCount: pms };
  }, [machines]);

  const activePrintRecord = printRecord || records[0] || SEED_RECORDS[0];
  const activePrintMachine = machineMap.get(activePrintRecord?.machineId || '');

  const mobilePageTitle =
    activeTab === 'dashboard'
      ? 'Tableau de Bord GMAO'
      : activeTab === 'journal'
      ? 'Archives & Journal Technique'
      : activeTab === 'editor'
      ? editingRecord
        ? 'Modifier la fiche'
        : 'Nouvelle fiche'
      : activeTab === 'machines'
      ? activeDossierMachineId
        ? `Dossier ${machineMap.get(activeDossierMachineId)?.code || ''}`
        : 'Parc Machines & Dossiers IEC 81346'
      : activeTab === 'components'
      ? 'Catalogue Composants & Arborescence BOM'
      : activeTab === 'spares'
      ? 'Catalogue Pièces de Rechange (eCl@ss / ISO 8000)'
      : activeTab === 'preventive'
      ? 'Maintenance Préventive & Catalogue Gammes EN 13306'
      : 'Données & PWA';

  return (
    <div className="min-h-dvh flex flex-col bg-[#F2F4F7] text-[#0F172A] theme-transition">
      {showSplash && (
        <SplashScreen
          isDataReady={isLoaded}
          storageBackend={storageBackend}
          onComplete={() => setShowSplash(false)}
        />
      )}

      <PWAUpdatePrompt />

      <AppHeader
        activeTab={activeTab}
        recordsCount={records.length}
        machinesCount={machines.length}
        componentsCount={componentsCount}
        sparesCount={spareParts.length}
        pmPlansCount={pmPlansCount}
        isOnline={isOnline}
        storageBackend={storageBackend}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSelectTab={setActiveTab}
        onOpenNewEditor={() => handleOpenNewEditor(null)}
        onOpenMachines={() => {
          setActiveDossierMachineId(null);
          setActiveTab('machines');
        }}
        onQuickExport={handleQuickExportHeader}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 md:left-auto md:right-6 md:translate-x-0 z-40 w-[calc(100%-2rem)] max-w-sm rounded-full bg-[#0F172A] text-white px-5 py-3 text-xs font-semibold shadow-xl flex items-center justify-between gap-3 no-print"
        >
          <span className="truncate">{toastMessage}</span>
          <button
            type="button"
            onClick={clearToast}
            aria-label="Fermer la notification"
            className="text-slate-400 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <main className="flex-1 flex flex-col justify-between w-full max-w-[1120px] mx-auto px-3.5 sm:px-6 pt-3 pb-28 md:pb-8 no-print">
        <div className="flex-1 flex flex-col">
        <motion.div

          key={`title-${activeTab}-${activeDossierMachineId || 'root'}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="flex items-end justify-between gap-3 px-1 pb-3"
        >
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {mobilePageTitle}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-0.5">
              <span className="font-mono font-semibold text-[#0369A1] tabular-nums">
                {records.length} fiche(s)
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{machines.length} machine(s)</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{componentsCount} organe(s) BOM</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{spareParts.length} SKU(s)</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px]">
                {!isLoaded
                  ? 'Chargement...'
                  : storageDiagnostics.persisted
                  ? `${storageBackend} Protégé`
                  : `${storageBackend} Local`}
                {isInstalled ? ' · App PWA' : ''}
              </span>
            </div>
          </div>

          {(activeTab === 'dashboard' || activeTab === 'journal') && (
            <button
              type="button"
              onClick={() => handleOpenNewEditor(null)}
              className="md:hidden min-h-[42px] px-3.5 py-2 rounded-full bg-[#0369A1] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs active:scale-[0.97] transition-transform shrink-0 cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Nouvelle</span>
            </button>
          )}
        </motion.div>

        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div
              key="tab-dashboard"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              <DashboardView
                machines={machines}
                records={records}
                machineMap={machineMap}
                onOpenArchiveMonth={handleOpenArchiveMonth}
                onOpenArchiveByType={handleOpenArchiveByType}
                onOpenMachineDossier={handleOpenMachineDossier}
                onNewRecordForMachine={handleOpenNewEditor}
                onOpenPrintModal={handleOpenPrintModal}
                onEditRecord={handleEditRecord}
              />
            </motion.div>
          )}

          {activeTab === 'journal' && (
            <motion.div
              key="tab-journal"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-3.5"
            >
              <JournalFiltersCard
                filterCriteria={filterCriteria}
                onChangeFilters={setFilterCriteria}
                onResetFilters={resetFilters}
                onOpenMobileFilters={() => setIsMobileFilterSheetOpen(true)}
                totalRecordsCount={records.length}
                filteredCount={filteredRecords.length}
                correctiveCount={correctiveCount}
                preventiveCount={preventiveCount}
                noteCount={noteCount}
                activeAdvancedFilterCount={activeAdvancedFilterCount}
                machinesCount={machines.length}
                machineFilterOptions={machineFilterOptions}
                familyFilterOptions={familyFilterOptions}
                statusFilterOptions={statusFilterOptions}
                monthFilterOptions={monthFilterOptions}
              />

              {filteredRecords.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="bg-white border border-slate-900/[0.06] rounded-[26px] p-8 text-center"
                >
                  <ClipboardList className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <h3 className="text-sm font-bold text-slate-800">
                    Aucune entrée technique ne correspond aux critères
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 mb-4">
                    Modifiez vos filtres (mois, machine, catégorie) ou rédigez un nouveau rapport
                    d’intervention.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="min-h-[44px] px-5 py-2 rounded-full bg-[#0369A1] text-white text-xs font-bold hover:bg-[#0284C7] transition-colors cursor-pointer"
                  >
                    Réinitialiser les filtres
                  </button>
                </motion.div>
              ) : (
                <MonthlyArchiveList
                  records={filteredRecords}
                  machineMap={machineMap}
                  selectedMonth={filterCriteria.month || 'ALL'}
                  onSelectMonthFilter={(monthKey) =>
                    setFilterCriteria((prev) => ({ ...prev, month: monthKey }))
                  }
                  onOpenPrintModal={handleOpenPrintModal}
                  onEditRecord={handleEditRecord}
                  onDuplicateRecord={handleDuplicateRecord}
                  onDeleteRecord={(r) => setDeleteTarget({ kind: 'record', record: r })}
                  onOpenMachineDossier={handleOpenMachineDossier}
                  onApproveRecord={handleApproveRecord}
                />
              )}
            </motion.div>
          )}

          {activeTab === 'editor' && (
            <motion.div
              key="tab-editor"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              <Suspense fallback={<TabLoadingFallback />}>
                <EntryEditor
                  machines={machines}
                  existingRecords={records}
                  spareParts={spareParts}
                  initialRecord={editingRecord}
                  preselectedMachineId={preselectedMachineId}
                  onSaveRecord={handleSaveRecord}
                  onAddSparePart={(draft) => {
                    const created = addSparePartToCatalogue(draft);
                    showToast(`Pièce ${created.sku} (${created.groupNoun}) créée au catalogue.`);
                    return created;
                  }}
                  onCancel={() => {
                    setEditingRecord(null);
                    setActiveTab('journal');
                  }}
                  onNavigateToMachines={() => setActiveTab('machines')}
                />
              </Suspense>
            </motion.div>
          )}

          {activeTab === 'machines' && (
            <motion.div
              key="tab-machines"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              <Suspense fallback={<TabLoadingFallback />}>
                <MachineRegistryView
                  machines={machines}
                  records={records}
                  spareParts={spareParts}
                  activeDossierMachineId={activeDossierMachineId}
                  onSelectDossierMachine={setActiveDossierMachineId}
                  onSaveMachine={handleSaveMachine}
                  onDeleteMachine={(m) => {
                    const linkedCount = records.filter((r) => r.machineId === m.id).length;
                    setDeleteTarget({
                      kind: 'machine',
                      machine: m,
                      linkedRecordsCount: linkedCount,
                    });
                  }}
                  onNewRecordForMachine={(mId) => handleOpenNewEditor(mId)}
                  onExecutePmPlan={handleExecutePmPlan}
                  onInstallTemplate={async (mId, tplId, opts) => {
                    const tag = await installAssemblyTemplate(mId, tplId, opts);
                    if (tag) {
                      showToast(`Assemblage ${tag} installé + Gammes PM générées.`);
                    }
                    return tag;
                  }}
                  onOpenSparesCatalog={() => setActiveTab('spares')}
                  onOpenPrintModal={handleOpenPrintModal}
                  onEditRecord={handleEditRecord}
                  onDuplicateRecord={handleDuplicateRecord}
                  onDeleteRecord={(r) => setDeleteTarget({ kind: 'record', record: r })}
                  onApproveRecord={handleApproveRecord}
                />
              </Suspense>
            </motion.div>
          )}

          {activeTab === 'components' && (
            <motion.div
              key="tab-components"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              <Suspense fallback={<TabLoadingFallback />}>
                <ComponentsCatalogView
                  machines={machines}
                  spareParts={spareParts}
                  onOpenMachineDossier={handleOpenMachineDossier}
                  onNewRecordForMachine={(mId) => handleOpenNewEditor(mId)}
                  onInstallTemplate={async (mId, tplId, opts) => {
                    const tag = await installAssemblyTemplate(mId, tplId, opts);
                    if (tag) {
                      showToast(`Assemblage ${tag} monté + Gammes PM héritées.`);
                    }
                    return tag;
                  }}
                />
              </Suspense>
            </motion.div>
          )}

          {activeTab === 'spares' && (
            <motion.div
              key="tab-spares"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              <Suspense fallback={<TabLoadingFallback />}>
                <SparePartsCatalogView
                  spareParts={spareParts}
                  machines={machines}
                  onAddSparePart={(draft) => {
                    const created = addSparePartToCatalogue(draft);
                    showToast(`Pièce SKU ${created.sku} (${created.groupNoun}) créée au Magasin.`);
                    return created;
                  }}
                  onUpdateSparePartStock={(sku, delta) => {
                    updateSparePartStock(sku, delta);
                    showToast(
                      `Stock SKU ${sku} mis à jour (${delta > 0 ? `+${delta}` : delta}).`
                    );
                  }}
                  onOpenMachineDossier={handleOpenMachineDossier}
                />
              </Suspense>
            </motion.div>
          )}

          {activeTab === 'preventive' && (
            <motion.div
              key="tab-preventive"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              <Suspense fallback={<TabLoadingFallback />}>
                <PreventiveCatalogView
                  machines={machines}
                  records={records}
                  spareParts={spareParts}
                  machineMap={machineMap}
                  onExecutePmPlan={handleExecutePmPlan}
                  onAddCustomPmPlan={async (input) => {
                    const created = await addCustomPmPlanToMachine(input);
                    if (created) {
                      showToast(`Gamme ${created.taskCode} ajoutée au Catalogue PM.`);
                    }
                    return created;
                  }}
                  onOpenMachineDossier={handleOpenMachineDossier}
                  onOpenPrintModal={handleOpenPrintModal}
                  onEditRecord={handleEditRecord}
                  onDuplicateRecord={handleDuplicateRecord}
                  onDeleteRecord={(r) => setDeleteTarget({ kind: 'record', record: r })}
                  onApproveRecord={handleApproveRecord}
                />
              </Suspense>
            </motion.div>
          )}

          {activeTab === 'backup' && (
            <motion.div
              key="tab-backup"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              <Suspense fallback={<TabLoadingFallback />}>
                <BackupView
                  machines={machines}
                  records={records}
                  auditLogs={auditLogs}
                  spareParts={spareParts}
                  storageBackend={storageBackend}
                  storageDiagnostics={storageDiagnostics}
                  onRequestPersistentStorage={refreshStorageDiagnostics}
                  onImportData={importData}
                  onRestoreSeedData={handleRestoreSeed}
                />
              </Suspense>
            </motion.div>
          )}
        </AnimatePresence>
        </div>

        {/* ConstrainedBox Bottom Distribution Anchor: eliminates dead viewport void on large screens while remaining scrollable on compact viewports */}
        <footer className="mt-8 pt-4 border-t border-slate-900/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-1">
          <div className="flex flex-wrap items-center gap-1.5 font-mono">
            <span className="font-bold text-slate-700">GMAO Field Ledger v2.2</span>
            <span aria-hidden="true">·</span>
            <span>ISO 14224 · IEC 81346 · EN 13306 · eCl@ss</span>
          </div>
          <div className="font-mono text-[10.5px] text-slate-500">
            Rendu Lazy Builder actif (20 éléments/lot + IntersectionObserver + content-visibility)
          </div>
        </footer>
      </main>


      <MobileBottomNav
        activeTab={activeTab}
        onSelectDashboard={() => setActiveTab('dashboard')}
        onSelectJournal={() => setActiveTab('journal')}
        onSelectEditor={() => handleOpenNewEditor(null)}
        onSelectMachines={() => {
          setActiveDossierMachineId(null);
          setActiveTab('machines');
        }}
        onSelectBackup={() => setActiveTab('backup')}
      />

      <MobileFilterSheet
        isOpen={isMobileFilterSheetOpen}
        onClose={() => setIsMobileFilterSheetOpen(false)}
        filterCriteria={filterCriteria}
        onChangeFilters={setFilterCriteria}
        onResetAll={resetFilters}
        filteredCount={filteredRecords.length}
        machinesCount={machines.length}
        machineFilterOptions={machineFilterOptions}
        familyFilterOptions={familyFilterOptions}
        typeFilterOptions={typeFilterOptions}
        statusFilterOptions={statusFilterOptions}
        monthFilterOptions={monthFilterOptions}
      />

      <DeleteConfirmModal
        target={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {activePrintRecord && (
        <Suspense fallback={null}>
          <A4ReportSheet
            record={
              records.find((r) => r.id === activePrintRecord.id) || activePrintRecord
            }
            machine={activePrintMachine}
            spareParts={spareParts}
            isModalOpen={isPrintModalOpen}
            onCloseModal={() => setIsPrintModalOpen(false)}
            onEditRecord={handleEditRecord}
            onApproveRecord={handleApproveRecord}
          />
        </Suspense>
      )}
    </div>
  );
}
