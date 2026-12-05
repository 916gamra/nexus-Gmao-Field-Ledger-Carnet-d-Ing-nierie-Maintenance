import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Boxes, Search, Wrench, X } from 'lucide-react';
import {
  CriticalityClass,
  EngineeringRecord,
  Machine,
  MachinePmPlanItem,
  MachineSubSystemCode,
  SparePartCatalogueItem,
} from '../domain/types';
import {
  buildMachineRecord,
  computeMachineDossierSummary,
  validateMachineInput,
} from '../domain/ledgerLogic';
import { OneUISelect, SelectOption } from './OneUISelect';
import { LazyListBuilder } from './LazyListBuilder';
import { MachineFormCard } from './MachineFormCard';
import { MachineCard } from './MachineCard';
import { MachineDossierView } from './MachineDossierView';


interface MachineRegistryViewProps {
  machines: Machine[];
  records: EngineeringRecord[];
  spareParts: ReadonlyArray<SparePartCatalogueItem>;
  activeDossierMachineId: string | null;
  onSelectDossierMachine: (machineId: string | null) => void;
  onSaveMachine: (machine: Machine) => void;
  onDeleteMachine: (machine: Machine) => void;
  onNewRecordForMachine: (machineId: string) => void;
  onExecutePmPlan?: (machine: Machine, pmPlan: MachinePmPlanItem) => void;
  onInstallTemplate: (
    machineId: string,
    templateId: string,
    options?: {
      customName?: string;
      subSystem?: MachineSubSystemCode;
      customSpecs?: Record<string, string>;
      criticality?: CriticalityClass;
    }
  ) => Promise<string | null>;
  onOpenSparesCatalog: () => void;
  onOpenPrintModal: (record: EngineeringRecord) => void;
  onEditRecord: (record: EngineeringRecord) => void;
  onDuplicateRecord: (record: EngineeringRecord) => void;
  onDeleteRecord: (record: EngineeringRecord) => void;
  onApproveRecord?: (recordId: string) => void;
}

export const MachineRegistryView: React.FC<MachineRegistryViewProps> = ({
  machines,
  records,
  spareParts,
  activeDossierMachineId,
  onSelectDossierMachine,
  onSaveMachine,
  onDeleteMachine,
  onNewRecordForMachine,
  onExecutePmPlan,
  onInstallTemplate,
  onOpenSparesCatalog,
  onOpenPrintModal,
  onEditRecord,
  onDuplicateRecord,
  onDeleteRecord,
  onApproveRecord,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [family, setFamily] = useState('');
  const [zone, setZone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [searchMachine, setSearchMachine] = useState('');
  const [selectedFamilyFilter, setSelectedFamilyFilter] = useState<string>('ALL');
  const [isMobileFormOpen, setIsMobileFormOpen] = useState(false);

  const distinctFamilies = useMemo(
    () => Array.from(new Set(machines.map((m) => m.family))).sort(),
    [machines]
  );

  const familyFilterOptions = useMemo<SelectOption[]>(
    () => [
      { value: 'ALL', label: `Toutes les familles (${distinctFamilies.length})` },
      ...distinctFamilies.map((f) => ({ value: f, label: f })),
    ],
    [distinctFamilies]
  );

  const filteredMachines = useMemo(() => {
    const q = searchMachine.toLowerCase().trim();
    return machines.filter((m) => {
      if (selectedFamilyFilter !== 'ALL' && m.family !== selectedFamilyFilter) {
        return false;
      }
      if (!q) return true;
      return (
        m.code.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.family.toLowerCase().includes(q) ||
        (m.zone || '').toLowerCase().includes(q)
      );
    });
  }, [machines, searchMachine, selectedFamilyFilter]);

  const machineStatsMap = useMemo(() => {
    const stats = new Map<string, { count: number; lastDate: string | null }>();
    for (const m of machines) {
      const summary = computeMachineDossierSummary(m.id, records);
      stats.set(m.id, {
        count: summary.machineRecords.length,
        lastDate: summary.lastDate,
      });
    }
    return stats;
  }, [machines, records]);

  const handleEditClick = (m: Machine) => {
    setEditingId(m.id);
    setCode(m.code);
    setName(m.name);
    setFamily(m.family);
    setZone(m.zone || '');
    setFormError(null);
    setIsMobileFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetForm = () => {
    setEditingId(null);
    setCode('');
    setName('');
    setFamily('');
    setZone('');
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validation = validateMachineInput(
      { id: editingId || undefined, code, name, family, zone },
      machines
    );

    if (!validation.valid) {
      setFormError(validation.error);
      return;
    }

    const existing = editingId ? machines.find((x) => x.id === editingId) : undefined;
    const machineObj = buildMachineRecord({
      id: editingId || undefined,
      normalizedCode: validation.normalizedCode,
      name,
      family,
      zone,
      serialNumber: existing?.serialNumber,
      manufacturer: existing?.manufacturer,
      powerRating: existing?.powerRating,
      createdAt: existing?.createdAt,
      bomNodes: existing?.bomNodes,
      pmPlans: existing?.pmPlans,
    });

    onSaveMachine(machineObj);
    handleResetForm();
    setIsMobileFormOpen(false);
  };

  if (activeDossierMachineId) {
    const dossierMachine = machines.find((m) => m.id === activeDossierMachineId);
    return (
      <MachineDossierView
        machine={dossierMachine}
        records={records}
        spareParts={spareParts}
        onBack={() => onSelectDossierMachine(null)}
        onNewRecordForMachine={onNewRecordForMachine}
        onExecutePmPlan={onExecutePmPlan}
        onInstallTemplate={onInstallTemplate}
        onOpenPrintModal={onOpenPrintModal}
        onEditRecord={onEditRecord}
        onDuplicateRecord={onDuplicateRecord}
        onDeleteRecord={onDeleteRecord}
        onApproveRecord={onApproveRecord}
      />
    );
  }

  const editingMachine = editingId ? machines.find((m) => m.id === editingId) || null : null;

  return (
    <div className="space-y-4">
      {/* Top Bar: Active Parc Machines Indicator + Direct Link to Dedicated eCl@ss Spares Catalog */}
      <div className="bg-white border border-slate-900/[0.06] rounded-[24px] p-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 px-2">
          <Wrench className="w-4 h-4 text-[#0369A1] shrink-0" />
          <span className="text-xs sm:text-sm font-extrabold text-slate-900">
            Parc Machines &amp; Arborescence IEC 81346 ({machines.length})
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenSparesCatalog}
          className="min-h-[38px] px-4 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#047857] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Boxes className="w-3.5 h-3.5 shrink-0" />
          <span>Ouvrir Magasin Pièces eCl@ss ({spareParts.length} SKUs)</span>
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
        <MachineFormCard
          editingMachine={editingMachine}
          distinctFamilies={distinctFamilies}
          isExpandedMobile={isMobileFormOpen}
          onToggleMobileExpand={() => setIsMobileFormOpen((prev) => !prev)}
          code={code}
          name={name}
          family={family}
          zone={zone}
          formError={formError}
          onChangeCode={setCode}
          onChangeName={setName}
          onChangeFamily={setFamily}
          onChangeZone={setZone}
          onSubmit={handleSubmit}
          onCancelEdit={() => {
            handleResetForm();
            setIsMobileFormOpen(false);
          }}
        />

        <div className="lg:col-span-7 lg:border-l lg:border-slate-900/[0.06] lg:pl-7 pt-4 border-t border-slate-900/[0.07] lg:pt-0 lg:border-t-0 space-y-3.5">
          <div className="sticky top-[calc(env(safe-area-inset-top,0px)+118px)] sm:top-[calc(env(safe-area-inset-top,0px)+122px)] z-20 rounded-[26px] p-3 sm:p-4 bg-white/50 backdrop-blur-2xl backdrop-saturate-180 border border-white/95 ring-1 ring-slate-900/[0.08] shadow-[0_20px_44px_-10px_rgba(15,23,42,0.18),0_8px_18px_-6px_rgba(15,23,42,0.09),inset_0_1px_1px_rgba(255,255,255,0.98)] will-change-transform">
            <div className="flex items-start justify-between gap-2 mb-2.5">
              <div className="min-w-0">
                <h2 className="text-[15px] sm:text-base font-bold text-slate-900 leading-snug">
                  Parc Machines Enregistré (Hiérarchie IEC 81346)
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-600 leading-snug">
                  Touchez une machine pour ouvrir son arbre BOM (3 systèmes) et ses gammes PM
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-white/70 border border-white/90 ring-1 ring-slate-900/[0.06] shadow-[0_2px_6px_rgba(15,23,42,0.04)] font-mono text-[11px] sm:text-xs font-bold text-[#0369A1] tabular-nums shrink-0 whitespace-nowrap">
                {filteredMachines.length}/{machines.length} équip.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-7 relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchMachine}
                  onChange={(e) => setSearchMachine(e.target.value)}
                  placeholder="Filtrer par code (ELV-06), nom, zone..."
                  aria-label="Rechercher une machine"
                  className="w-full min-h-[40px] sm:min-h-[42px] rounded-full border border-white/90 ring-1 ring-slate-900/[0.07] bg-white/65 pl-10 pr-8 py-1.5 text-xs text-slate-900 placeholder:text-slate-500 shadow-[0_2px_6px_rgba(15,23,42,0.04),inset_0_1px_1px_rgba(255,255,255,0.9)] focus:bg-white/95 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 transition-colors"
                />
                {searchMachine && (
                  <button
                    type="button"
                    onClick={() => setSearchMachine('')}
                    aria-label="Effacer la recherche machine"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="sm:col-span-5">
                <OneUISelect
                  id="machine-fleet-family-filter"
                  ariaLabel="Filtrer par famille de machine"
                  sheetTitle="Famille d’équipement"
                  value={selectedFamilyFilter}
                  options={familyFilterOptions}
                  onChange={(val) => setSelectedFamilyFilter(val)}
                  variant="glass"
                  size="sm"
                  minMenuWidth={230}
                />
              </div>
            </div>
          </div>

          {filteredMachines.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
              <Wrench className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">
                Aucune machine ne correspond au filtre
              </p>
            </div>
          ) : (
            <LazyListBuilder
              items={filteredMachines}
              getItemKey={(m) => m.id}
              initialBatchSize={20}
              batchIncrement={20}
              itemLabelSingular="équipement"
              itemLabelPlural="équipements"
              className="space-y-2.5"
              resetKey={`${searchMachine}|${selectedFamilyFilter}`}
              renderItem={(m, idx) => {
                const stat = machineStatsMap.get(m.id);
                return (
                  <MachineCard
                    machine={m}
                    recordsCount={stat?.count ?? 0}
                    lastDate={stat?.lastDate ?? null}
                    index={idx}
                    onOpenDossier={onSelectDossierMachine}
                    onNewRecord={onNewRecordForMachine}
                    onEdit={handleEditClick}
                    onDelete={onDeleteMachine}
                  />
                );
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};


