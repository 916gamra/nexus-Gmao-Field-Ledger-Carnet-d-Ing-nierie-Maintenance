import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  CalendarClock,
  CheckCircle2,
  FolderOpen,
  Package,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  EngineeringRecord,
  IsoPmActivityCode,
  Machine,
  MachineConditionType,
  MachinePmPlanItem,
  PmStrategyType,
  SparePartCatalogueItem,
} from '../domain/types';
import {
  computeFleetReliabilityMetrics,
  ISO_PM_ACTIVITY_META,
} from '../domain/isoCatalog';
import { computeBoundedStaggerDelay } from '../domain/lazyListLogic';
import { LazyListBuilder } from './LazyListBuilder';
import { OneUISelect, SelectOption } from './OneUISelect';
import { RecordCard } from './RecordCard';


interface PreventiveCatalogViewProps {
  machines: ReadonlyArray<Machine>;
  records: ReadonlyArray<EngineeringRecord>;
  spareParts: ReadonlyArray<SparePartCatalogueItem>;
  machineMap: ReadonlyMap<string, Machine>;
  onExecutePmPlan: (machine: Machine, pmPlan: MachinePmPlanItem) => void;
  onAddCustomPmPlan: (input: {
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
  }) => Promise<MachinePmPlanItem | null>;
  onOpenMachineDossier: (machineId: string) => void;
  onOpenPrintModal: (record: EngineeringRecord) => void;
  onEditRecord: (record: EngineeringRecord) => void;
  onDuplicateRecord: (record: EngineeringRecord) => void;
  onDeleteRecord: (record: EngineeringRecord) => void;
  onApproveRecord?: (recordId: string) => void;
}

export const PreventiveCatalogView: React.FC<PreventiveCatalogViewProps> = ({
  machines,
  records,
  spareParts,
  machineMap,
  onExecutePmPlan,
  onAddCustomPmPlan,
  onOpenMachineDossier,
  onOpenPrintModal,
  onEditRecord,
  onDuplicateRecord,
  onDeleteRecord,
  onApproveRecord,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [machineFilter, setMachineFilter] = useState<string>('ALL');
  const [activityFilter, setActivityFilter] = useState<'ALL' | IsoPmActivityCode>('ALL');
  const [strategyFilter, setStrategyFilter] = useState<'ALL' | PmStrategyType>('ALL');

  // Custom PM Plan Creator Drawer
  const [isCreatorOpen, setIsCreatorOpen] = useState(false);
  const [pmMachineId, setPmMachineId] = useState<string>(machines[0]?.id || '');
  const [pmBomTag, setPmBomTag] = useState<string>(
    machines[0]?.bomNodes?.[0]?.tag || ''
  );
  const [pmActivity, setPmActivity] = useState<IsoPmActivityCode>('MON');
  const [pmStrategy, setPmStrategy] = useState<PmStrategyType>('CBM');
  const [pmTitle, setPmTitle] = useState('');
  const [pmFreqVal, setPmFreqVal] = useState(30);
  const [pmFreqUnit, setPmFreqUnit] = useState<'DAYS' | 'HOURS' | 'CYCLES'>('DAYS');
  const [pmCondition, setPmCondition] = useState<MachineConditionType>('SHUTDOWN');
  const [pmCriteria, setPmCriteria] = useState('');
  const [pmSpareSku, setPmSpareSku] = useState('');

  const sparePartsMap = useMemo(() => {
    const map = new Map<string, SparePartCatalogueItem>();
    for (const sp of spareParts) {
      map.set(sp.sku, sp);
    }
    return map;
  }, [spareParts]);

  const allPmPlansWithMachine = useMemo(() => {
    const list: Array<{ machine: Machine; plan: MachinePmPlanItem }> = [];
    for (const m of machines) {
      for (const p of m.pmPlans || []) {
        list.push({ machine: m, plan: p });
      }
    }
    return list;
  }, [machines]);

  const preventiveRecords = useMemo(
    () =>
      records
        .filter((r) => r.type === 'preventive')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [records]
  );

  const reliability = useMemo(
    () => computeFleetReliabilityMetrics(machines, records),
    [machines, records]
  );

  const stats = useMemo(() => {
    let cbmCount = 0;
    let shutdownCount = 0;
    for (const { plan } of allPmPlansWithMachine) {
      if (plan.strategy === 'CBM') cbmCount++;
      if (plan.machineCondition === 'SHUTDOWN') shutdownCount++;
    }
    return {
      totalPlans: allPmPlansWithMachine.length,
      cbmCount,
      shutdownCount,
      executedPreventiveCount: preventiveRecords.length,
    };
  }, [allPmPlansWithMachine, preventiveRecords.length]);

  const filteredPlans = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return allPmPlansWithMachine.filter(({ machine, plan }) => {
      if (machineFilter !== 'ALL' && machine.id !== machineFilter) return false;
      if (activityFilter !== 'ALL' && plan.isoActivity !== activityFilter) return false;
      if (strategyFilter !== 'ALL' && plan.strategy !== strategyFilter) return false;
      if (!q) return true;

      return (
        plan.taskCode.toLowerCase().includes(q) ||
        plan.title.toLowerCase().includes(q) ||
        plan.bomNodeTag.toLowerCase().includes(q) ||
        plan.acceptanceCriteria.toLowerCase().includes(q) ||
        machine.code.toLowerCase().includes(q)
      );
    });
  }, [allPmPlansWithMachine, searchQuery, machineFilter, activityFilter, strategyFilter]);

  const machineFilterOptions = useMemo<SelectOption[]>(
    () => [
      { value: 'ALL', label: `Toutes les machines (${machines.length})` },
      ...machines.map((m) => ({
        value: m.id,
        badge: m.code,
        label: m.name,
        subtitle: `${(m.pmPlans || []).length} gamme(s) PM`,
      })),
    ],
    [machines]
  );

  const activityFilterOptions = useMemo<SelectOption[]>(
    () => [
      { value: 'ALL', label: 'Toutes les activités EN 13306 (6)' },
      ...(Object.keys(ISO_PM_ACTIVITY_META) as IsoPmActivityCode[]).map((code) => ({
        value: code,
        badge: code,
        label: ISO_PM_ACTIVITY_META[code].label,
      })),
    ],
    []
  );

  const selectedCreatorMachine = useMemo(
    () => machines.find((m) => m.id === pmMachineId) || machines[0],
    [machines, pmMachineId]
  );

  const creatorMachineOptions = useMemo<SelectOption[]>(
    () =>
      machines.map((m) => ({
        value: m.id,
        badge: m.code,
        label: m.name,
        subtitle: m.family,
      })),
    [machines]
  );

  const creatorBomTagOptions = useMemo<SelectOption[]>(
    () =>
      (selectedCreatorMachine?.bomNodes || []).map((n) => ({
        value: n.tag,
        badge: n.tag,
        label: n.name,
        subtitle: `Classe ${n.criticality}`,
      })),
    [selectedCreatorMachine]
  );

  const creatorActivityOptions = useMemo<SelectOption<IsoPmActivityCode>[]>(
    () =>
      (Object.keys(ISO_PM_ACTIVITY_META) as IsoPmActivityCode[]).map((act) => ({
        value: act,
        badge: act,
        label: ISO_PM_ACTIVITY_META[act].label,
      })),
    []
  );

  const creatorStrategyOptions = useMemo<SelectOption<PmStrategyType>[]>(
    () => [
      { value: 'CBM', badge: 'CBM', label: 'Conditionnelle (CBM / Métrologie)' },
      { value: 'SYSTEMATIC', badge: 'SYS', label: 'Systématique (Calendrier / Heures)' },
    ],
    []
  );

  const strategyFilterOptions = useMemo<SelectOption<'ALL' | PmStrategyType>[]>(
    () => [
      { value: 'ALL', label: 'Stratégie : Toutes' },
      { value: 'CBM', badge: 'CBM', label: 'Conditionnel (CBM)' },
      { value: 'SYSTEMATIC', badge: 'SYS', label: 'Systématique' },
    ],
    []
  );

  const freqUnitOptions = useMemo<SelectOption<'DAYS' | 'HOURS' | 'CYCLES'>[]>(
    () => [
      { value: 'DAYS', label: 'Jours' },
      { value: 'HOURS', label: 'Heures' },
      { value: 'CYCLES', label: 'Cycles' },
    ],
    []
  );

  const conditionOptions = useMemo<SelectOption<MachineConditionType>[]>(
    () => [
      { value: 'SHUTDOWN', badge: 'LOTO', label: '🔒 À l’arrêt consigné (LOTO)' },
      { value: 'RUNNING', badge: 'RUN', label: '⚡ En marche (Mesure dynamique)' },
    ],
    []
  );

  const sparePartSelectOptions = useMemo<SelectOption[]>(
    () => [
      { value: '', label: '— Aucune pièce —' },
      ...spareParts.map((sp) => ({
        value: sp.sku,
        badge: sp.sku,
        label: `${sp.groupNoun} (${sp.designationSpecs})`,
        subtitle: `Stock : ${sp.stockQty}`,
      })),
    ],
    [spareParts]
  );

  const handlePrefillFromAutoPm = (mId: string) => {
    const m = machines.find((x) => x.id === mId);
    if (!m) return;
    const topNode = [...(m.bomNodes || [])].sort(
      (a, b) => b.cumulativeDowntimeMinutes - a.cumulativeDowntimeMinutes
    )[0];

    setPmMachineId(m.id);
    setPmBomTag(topNode?.tag || '');
    setPmActivity('MON');
    setPmStrategy('CBM');
    setPmTitle(
      topNode
        ? `Contrôle préventif renforcé (Boucle Auto-PM ISO 14224) sur ${topNode.name}`
        : `Contrôle préventif périodique sur ${m.code}`
    );
    setPmFreqVal(24);
    setPmFreqUnit('DAYS');
    setPmCondition('SHUTDOWN');
    setPmCriteria(
      topNode
        ? `Absence d’échauffement, d’usure ou de défaut d’isolement sur ${topNode.tag}`
        : 'Conforme aux tolérances constructeur ISO 14224'
    );
    setPmSpareSku(topNode?.linkedSparePartSkus?.[0] || '');
    setIsCreatorOpen(true);
  };

  const handleCreatePmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pmMachineId || !pmTitle.trim()) return;
    await onAddCustomPmPlan({
      machineId: pmMachineId,
      bomNodeTag: pmBomTag || `${selectedCreatorMachine?.code || 'MAC'}-PWR-01`,
      isoActivity: pmActivity,
      strategy: pmStrategy,
      title: pmTitle,
      frequencyValue: pmFreqVal,
      frequencyUnit: pmFreqUnit,
      machineCondition: pmCondition,
      acceptanceCriteria: pmCriteria,
      linkedSparePartSku: pmSpareSku || undefined,
    });
    setPmTitle('');
    setPmCriteria('');
    setIsCreatorOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Row 1: Preventive Maintenance KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-900/[0.06] rounded-[22px] p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Catalogue Gammes PM
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#047857] tabular-nums">
              {stats.totalPlans}
            </span>
            <span className="text-xs font-semibold text-emerald-700">gammes EN 13306</span>
          </div>
        </div>

        <div className="bg-white border border-slate-900/[0.06] rounded-[22px] p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Conditionnel (CBM / MON)
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl sm:text-3xl font-extrabold text-purple-700 tabular-nums">
              {stats.cbmCount}
            </span>
            <span className="text-xs font-semibold text-slate-500">sur seuils physiques</span>
          </div>
        </div>

        <div className="bg-white border border-slate-900/[0.06] rounded-[22px] p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Sous Consignation LOTO
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#BE123C] tabular-nums">
              {stats.shutdownCount}
            </span>
            <span className="text-xs font-semibold text-rose-700">à l’arrêt complet</span>
          </div>
        </div>

        <div className="bg-white border border-slate-900/[0.06] rounded-[22px] p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Fiches PM Exécutées
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#0369A1] tabular-nums">
              {stats.executedPreventiveCount}
            </span>
            <span className="text-xs font-semibold text-slate-500">rapports archivés</span>
          </div>
        </div>
      </div>

      {/* Row 2: Boucle de Rétroaction Préventive (Auto-PM Feedback Loop ISO 14224) */}
      <div className="bg-white border border-slate-900/[0.06] rounded-[24px] p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#B45309]" />
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Boucle de Rétroaction Préventive (Correctif → Préventif ISO 14224)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Recommandations automatiques basées sur le MTBF et les arrêts curatifs des organes
              Classe A (Cœur Battant).
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsCreatorOpen((prev) => !prev)}
            className="min-h-[40px] px-4 py-1.5 rounded-full bg-[#047857] hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Nouvelle Gamme Préventive EN 13306</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {reliability.machineMetrics.map((m) => (
            <div
              key={m.machineId}
              className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded bg-[#0369A1] text-white">
                    {m.machineCode}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-slate-600">
                    MTBF : {m.mtbfDays !== null ? `${m.mtbfDays}j` : 'N/A'} · MTTR :{' '}
                    {m.mttrFormatted}
                  </span>
                </div>
                <h3 className="text-xs font-extrabold text-slate-900 truncate">{m.machineName}</h3>
                {m.autoPmRecommendation ? (
                  <p className="text-[11px] text-[#B45309] bg-amber-50 border border-amber-200/80 rounded-xl p-2 leading-snug font-medium">
                    ⚡ {m.autoPmRecommendation}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#047857] bg-emerald-50/80 border border-emerald-200/70 rounded-xl p-2 leading-snug font-medium">
                    ✓ Gammes préventives nominales — Aucun arrêt curatif critique.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => handlePrefillFromAutoPm(m.machineId)}
                className="w-full min-h-[34px] px-3 py-1 rounded-xl bg-white hover:bg-emerald-50 border border-slate-300 hover:border-[#047857] text-slate-800 hover:text-[#047857] text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Créer Gamme PM sur {m.machineCode}</span>
              </button>
            </div>
          ))}
        </div>

        {/* Custom PM Plan Creator Form */}
        {isCreatorOpen && (
          <form
            onSubmit={handleCreatePmSubmit}
            className="mt-3 rounded-2xl border-2 border-emerald-300 bg-emerald-50/40 p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-emerald-200 pb-2.5">
              <div className="text-xs sm:text-sm font-extrabold text-[#047857]">
                Création d’une Gamme Préventive Standardisée (EN 13306 / ISO 14224)
              </div>
              <button
                type="button"
                onClick={() => setIsCreatorOpen(false)}
                className="text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Fermer
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Machine *
                </label>
                <OneUISelect
                  id="pm-create-machine"
                  ariaLabel="Machine cible pour la gamme PM"
                  sheetTitle="Machine Cible"
                  value={pmMachineId}
                  options={creatorMachineOptions}
                  onChange={(nextId) => {
                    setPmMachineId(nextId);
                    const nextM = machines.find((x) => x.id === nextId);
                    setPmBomTag(nextM?.bomNodes?.[0]?.tag || '');
                  }}
                  size="sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tag Assemblage IEC 81346 *
                </label>
                <OneUISelect
                  id="pm-create-bomtag"
                  ariaLabel="Tag assemblage IEC 81346"
                  sheetTitle="Tag Assemblage IEC 81346"
                  value={pmBomTag}
                  options={creatorBomTagOptions}
                  onChange={setPmBomTag}
                  size="sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Activité ISO 14224 / EN 13306
                </label>
                <OneUISelect<IsoPmActivityCode>
                  id="pm-create-activity"
                  ariaLabel="Activité ISO 14224"
                  sheetTitle="Activité EN 13306"
                  value={pmActivity}
                  options={creatorActivityOptions}
                  onChange={setPmActivity}
                  size="sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Stratégie Préventive
                </label>
                <OneUISelect<PmStrategyType>
                  id="pm-create-strategy"
                  ariaLabel="Stratégie préventive"
                  sheetTitle="Stratégie Préventive"
                  value={pmStrategy}
                  options={creatorStrategyOptions}
                  onChange={setPmStrategy}
                  size="sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Intitulé Technique de la Gamme Préventive *
                </label>
                <input
                  type="text"
                  required
                  value={pmTitle}
                  onChange={(e) => setPmTitle(e.target.value)}
                  placeholder="Ex: Contrôle thermographique cosses 380V & vérification VAT 0.0V"
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900"
                />
              </div>

              <div className="flex gap-1.5">
                <div className="w-24">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Périodicité
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={pmFreqVal}
                    onChange={(e) =>
                      setPmFreqVal(Math.max(1, parseInt(e.target.value, 10) || 30))
                    }
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-2.5 font-mono text-xs font-bold text-slate-900"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Unité
                  </label>
                  <OneUISelect<'DAYS' | 'HOURS' | 'CYCLES'>
                    id="pm-create-frequnit"
                    ariaLabel="Unité de périodicité"
                    sheetTitle="Unité de Périodicité"
                    value={pmFreqUnit}
                    options={freqUnitOptions}
                    onChange={setPmFreqUnit}
                    size="sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  État Machine Requis
                </label>
                <OneUISelect<MachineConditionType>
                  id="pm-create-condition"
                  ariaLabel="État machine requis"
                  sheetTitle="État Machine Requis"
                  value={pmCondition}
                  options={conditionOptions}
                  onChange={setPmCondition}
                  size="sm"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Critère d’Acceptation Métrologique ISO 14224 *
                </label>
                <input
                  type="text"
                  required
                  value={pmCriteria}
                  onChange={(e) => setPmCriteria(e.target.value)}
                  placeholder="Ex: Tension fuite châssis = 0.0 V AC · Température cosses < 55°C"
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Pièce SKU eCl@ss associée
                </label>
                <OneUISelect
                  id="pm-create-sku"
                  ariaLabel="Pièce SKU eCl@ss associée"
                  sheetTitle="Pièce de Rechange SKU"
                  value={pmSpareSku}
                  options={sparePartSelectOptions}
                  onChange={setPmSpareSku}
                  size="sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="min-h-[40px] px-5 py-2 rounded-full bg-[#047857] hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Enregistrer la Gamme au Catalogue PM</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Row 3: Search & Filter Bar for Preventive Maintenance Plans Catalog */}
      <div className="bg-white border border-slate-900/[0.06] rounded-[24px] p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#047857]" />
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Catalogue Standardisé des Gammes Préventives (EN 13306 / ISO 14224)
              </h2>
              <p className="text-xs text-slate-500">
                Cliquez sur « Exécuter cette Gamme PM » pour générer le rapport pré-rempli avec ses
                critères d’acceptation.
              </p>
            </div>
          </div>
          <span className="font-mono text-xs font-bold text-[#047857] bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
            {filteredPlans.length} / {allPmPlansWithMachine.length} gammes
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher code gamme (PM-ELV06...), électrolyte, Minimess..."
              className="w-full min-h-[40px] rounded-full border border-slate-300 bg-[#F8FAFC] pl-10 pr-8 text-xs text-slate-900"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="lg:col-span-3">
            <OneUISelect
              id="pm-catalog-machine-filter"
              ariaLabel="Filtrer les gammes par machine"
              sheetTitle="Filtrer par Machine"
              value={machineFilter}
              options={machineFilterOptions}
              onChange={setMachineFilter}
              size="sm"
            />
          </div>

          <div className="lg:col-span-3">
            <OneUISelect
              id="pm-catalog-activity-filter"
              ariaLabel="Filtrer par activité EN 13306"
              sheetTitle="Activité Préventive EN 13306"
              value={activityFilter}
              options={activityFilterOptions}
              onChange={(v) => setActivityFilter(v as 'ALL' | IsoPmActivityCode)}
              size="sm"
            />
          </div>

          <div className="lg:col-span-2">
            <OneUISelect<'ALL' | PmStrategyType>
              id="pm-catalog-strategy-filter"
              ariaLabel="Filtrer par stratégie préventive"
              sheetTitle="Stratégie Préventive"
              value={strategyFilter}
              options={strategyFilterOptions}
              onChange={setStrategyFilter}
              size="sm"
            />
          </div>
        </div>
      </div>

      {/* Preventive Plans Cards (LazyListBuilder / ListView.builder Pattern) */}
      <LazyListBuilder
        items={filteredPlans}
        getItemKey={({ plan }) => plan.id}
        initialBatchSize={20}
        batchIncrement={20}
        itemLabelSingular="gamme préventive"
        itemLabelPlural="gammes préventives"
        className="space-y-3"
        resetKey={`${searchQuery}|${machineFilter}|${activityFilter}|${strategyFilter}`}
        renderItem={({ machine, plan }, idx) => {
          const actMeta = ISO_PM_ACTIVITY_META[plan.isoActivity];
          const sp = plan.linkedSparePartSku
            ? sparePartsMap.get(plan.linkedSparePartSku)
            : undefined;

          return (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.25,
                delay: computeBoundedStaggerDelay(idx, 20, 0.03, 0.18),
              }}
              className="bg-white border border-slate-900/[0.06] rounded-[24px] p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px] font-extrabold px-2.5 py-0.5 rounded bg-[#0F172A] text-white">
                    {plan.taskCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenMachineDossier(machine.id)}
                    className="font-mono text-[11px] font-extrabold px-2 py-0.5 rounded bg-[#E0F2FE] text-[#0369A1] hover:underline cursor-pointer"
                  >
                    {machine.code} · {plan.bomNodeTag}
                  </button>
                  <span
                    className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded border ${actMeta.badgeClass}`}
                  >
                    {actMeta.label}
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {plan.strategy === 'CBM'
                      ? 'Conditionnel (CBM / Métrologie)'
                      : 'Systématique'}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                      plan.machineCondition === 'SHUTDOWN'
                        ? 'bg-rose-50 text-[#BE123C]'
                        : 'bg-emerald-50 text-[#047857]'
                    }`}
                  >
                    {plan.machineCondition === 'SHUTDOWN'
                      ? '🔒 À l’arrêt (LOTO)'
                      : '⚡ En marche'}
                  </span>
                </div>

                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                  {plan.title}
                </h3>

                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 px-3 py-2 text-xs">
                  <span className="font-bold text-[#047857]">
                    Critère d’Acceptation ISO 14224 :{' '}
                  </span>
                  <span className="font-mono text-slate-800">{plan.acceptanceCriteria}</span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <span className="font-mono font-bold text-slate-800">
                    Périodicité : Tous les {plan.frequencyValue}{' '}
                    {plan.frequencyUnit === 'DAYS'
                      ? 'Jours'
                      : plan.frequencyUnit === 'HOURS'
                      ? 'Heures de marche'
                      : 'Cycles'}
                  </span>
                  {sp && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#0369A1] font-bold">
                      <Package className="w-3.5 h-3.5" />
                      <span>
                        Pièce SKU : {sp.sku} ({sp.groupNoun} {sp.designationSpecs} · Stock:{' '}
                        {sp.stockQty})
                      </span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap lg:flex-col items-stretch justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onExecutePmPlan(machine, plan)}
                  className="min-h-[42px] px-4 py-2 rounded-full bg-[#047857] hover:bg-emerald-700 active:scale-[0.97] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Exécuter cette Gamme PM</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenMachineDossier(machine.id)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#F2F4F7] hover:bg-slate-200/70 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[#0369A1]" />
                  <span>Dossier {machine.code}</span>
                </button>
              </div>
            </motion.div>
          );
        }}
      />

      {/* Row 4: Executed Preventive Maintenance Reports History */}
      <div className="pt-2 space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#047857]" />
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              Historique des Rapports Préventifs Exécutés ({preventiveRecords.length})
            </h3>
          </div>
        </div>

        <LazyListBuilder
          items={preventiveRecords}
          getItemKey={(rec) => rec.id}
          initialBatchSize={20}
          batchIncrement={20}
          itemLabelSingular="rapport préventif"
          itemLabelPlural="rapports préventifs"
          className="space-y-3"
          renderItem={(rec, idx) => (
            <RecordCard
              record={rec}
              machine={machineMap.get(rec.machineId)}
              index={idx}
              onOpenPrintModal={onOpenPrintModal}
              onEditRecord={onEditRecord}
              onDuplicateRecord={onDuplicateRecord}
              onDeleteRecord={onDeleteRecord}
              onOpenMachineDossier={onOpenMachineDossier}
              onApproveRecord={onApproveRecord}
            />
          )}
        />
      </div>
    </div>
  );
};

