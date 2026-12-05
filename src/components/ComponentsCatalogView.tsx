import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  FilePlus2,
  FolderOpen,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CriticalityClass,
  Machine,
  MachineBomNode,
  MachineSubSystemCode,
  SparePartCatalogueItem,
} from '../domain/types';
import { ASSEMBLY_TEMPLATES, MACHINE_SUBSYSTEMS } from '../domain/isoCatalog';
import { computeBoundedStaggerDelay } from '../domain/lazyListLogic';
import { LazyListBuilder } from './LazyListBuilder';
import { OneUISelect, SelectOption } from './OneUISelect';


interface ComponentsCatalogViewProps {
  machines: ReadonlyArray<Machine>;
  spareParts: ReadonlyArray<SparePartCatalogueItem>;
  onOpenMachineDossier: (machineId: string) => void;
  onNewRecordForMachine: (machineId: string) => void;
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
}

const CRITICALITY_BADGES: Record<CriticalityClass, { label: string; className: string }> = {
  A: {
    label: 'Classe A · Cœur Battant (Critique)',
    className: 'bg-rose-100 text-[#BE123C] border-rose-200',
  },
  B: {
    label: 'Classe B · Essentiel',
    className: 'bg-amber-100 text-[#B45309] border-amber-200',
  },
  C: {
    label: 'Classe C · Secondaire',
    className: 'bg-slate-100 text-slate-700 border-slate-300',
  },
};

export const ComponentsCatalogView: React.FC<ComponentsCatalogViewProps> = ({
  machines,
  spareParts,
  onOpenMachineDossier,
  onNewRecordForMachine,
  onInstallTemplate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [machineFilter, setMachineFilter] = useState<string>('ALL');
  const [subSystemFilter, setSubSystemFilter] = useState<'ALL' | MachineSubSystemCode>('ALL');
  const [criticalityFilter, setCriticalityFilter] = useState<'ALL' | CriticalityClass>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'TEMPLATE' | 'REVERSE_CM'>('ALL');

  // Plug & Play Mounting Drawer State
  const [isMountOpen, setIsMountOpen] = useState(false);
  const [targetMachineId, setTargetMachineId] = useState<string>(machines[0]?.id || '');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(ASSEMBLY_TEMPLATES[0].id);
  const [customAssemblyName, setCustomAssemblyName] = useState(ASSEMBLY_TEMPLATES[0].name);
  const [customCriticality, setCustomCriticality] = useState<CriticalityClass>(
    ASSEMBLY_TEMPLATES[0].defaultCriticality
  );
  const [customSpecs, setCustomSpecs] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const f of ASSEMBLY_TEMPLATES[0].attributeFields) {
      init[f.key] = f.defaultValue;
    }
    return init;
  });

  const selectedTemplate = useMemo(
    () =>
      ASSEMBLY_TEMPLATES.find((t) => t.id === selectedTemplateId) || ASSEMBLY_TEMPLATES[0],
    [selectedTemplateId]
  );

  const sparePartsMap = useMemo(() => {
    const map = new Map<string, SparePartCatalogueItem>();
    for (const sp of spareParts) {
      map.set(sp.sku, sp);
    }
    return map;
  }, [spareParts]);

  const allBomNodesWithMachine = useMemo(() => {
    const list: Array<{ machine: Machine; node: MachineBomNode }> = [];
    for (const m of machines) {
      for (const n of m.bomNodes || []) {
        list.push({ machine: m, node: n });
      }
    }
    return list;
  }, [machines]);

  const stats = useMemo(() => {
    let classA = 0;
    let reverseDiscovered = 0;
    let totalFailures = 0;
    for (const { node } of allBomNodesWithMachine) {
      if (node.criticality === 'A') classA++;
      if (node.source === 'REVERSE_CM') reverseDiscovered++;
      totalFailures += node.failureCount;
    }
    return {
      totalComponents: allBomNodesWithMachine.length,
      classA,
      reverseDiscovered,
      totalFailures,
      templatesCount: ASSEMBLY_TEMPLATES.length,
    };
  }, [allBomNodesWithMachine]);

  const filteredComponents = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return allBomNodesWithMachine.filter(({ machine, node }) => {
      if (machineFilter !== 'ALL' && machine.id !== machineFilter) return false;
      if (subSystemFilter !== 'ALL' && node.subSystem !== subSystemFilter) return false;
      if (criticalityFilter !== 'ALL' && node.criticality !== criticalityFilter) return false;
      if (sourceFilter !== 'ALL' && node.source !== sourceFilter) return false;
      if (!q) return true;

      const specsMatch = Object.entries(node.nameplateSpecs).some(
        ([k, v]) => k.toLowerCase().includes(q) || v.toLowerCase().includes(q)
      );
      const subUnitsMatch = node.subUnits.some((u) => u.toLowerCase().includes(q));
      const skusMatch = node.linkedSparePartSkus.some((s) => s.toLowerCase().includes(q));

      return (
        node.tag.toLowerCase().includes(q) ||
        node.name.toLowerCase().includes(q) ||
        node.category.toLowerCase().includes(q) ||
        machine.code.toLowerCase().includes(q) ||
        specsMatch ||
        subUnitsMatch ||
        skusMatch
      );
    });
  }, [
    allBomNodesWithMachine,
    searchQuery,
    machineFilter,
    subSystemFilter,
    criticalityFilter,
    sourceFilter,
  ]);

  const machineFilterOptions = useMemo<SelectOption[]>(
    () => [
      { value: 'ALL', label: `Toutes les machines (${machines.length})` },
      ...machines.map((m) => ({
        value: m.id,
        badge: m.code,
        label: m.name,
        subtitle: `${(m.bomNodes || []).length} composant(s) BOM`,
      })),
    ],
    [machines]
  );

  const subSystemFilterOptions = useMemo<SelectOption[]>(
    () => [
      { value: 'ALL', label: 'Tous les systèmes IEC 81346 (3)' },
      ...(Object.keys(MACHINE_SUBSYSTEMS) as MachineSubSystemCode[]).map((key) => ({
        value: key,
        badge: MACHINE_SUBSYSTEMS[key].shortCode,
        label: MACHINE_SUBSYSTEMS[key].label,
        subtitle: MACHINE_SUBSYSTEMS[key].metaphor,
      })),
    ],
    []
  );

  const targetMachineOptions = useMemo<SelectOption[]>(
    () =>
      machines.map((m) => ({
        value: m.id,
        badge: m.code,
        label: m.name,
        subtitle: m.family,
      })),
    [machines]
  );

  const templateSelectOptions = useMemo<SelectOption[]>(
    () =>
      ASSEMBLY_TEMPLATES.map((tpl) => ({
        value: tpl.id,
        badge: tpl.defaultSubSystem,
        label: tpl.name,
        subtitle: `${tpl.inheritedPmTasks.length} gamme(s) PM EN 13306 · ${tpl.defaultSparePartSkus.length} SKU(s)`,
      })),
    []
  );

  const criticalitySelectOptions = useMemo<SelectOption<CriticalityClass>[]>(
    () => [
      { value: 'A', badge: 'A', label: 'Classe A · Cœur Battant (Critique)' },
      { value: 'B', badge: 'B', label: 'Classe B · Essentiel' },
      { value: 'C', badge: 'C', label: 'Classe C · Secondaire' },
    ],
    []
  );

  const criticalityFilterOptions = useMemo<SelectOption<'ALL' | CriticalityClass>[]>(
    () => [
      { value: 'ALL', label: 'Criticité : Toutes' },
      { value: 'A', badge: 'A', label: 'Classe A (Critique)' },
      { value: 'B', badge: 'B', label: 'Classe B (Essentiel)' },
      { value: 'C', badge: 'C', label: 'Classe C (Secondaire)' },
    ],
    []
  );

  const handleSelectTemplateForMount = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const tpl = ASSEMBLY_TEMPLATES.find((t) => t.id === tplId) || ASSEMBLY_TEMPLATES[0];
    setCustomAssemblyName(tpl.name);
    setCustomCriticality(tpl.defaultCriticality);
    const specsInit: Record<string, string> = {};
    for (const f of tpl.attributeFields) {
      specsInit[f.key] = f.defaultValue;
    }
    setCustomSpecs(specsInit);
    if (!targetMachineId && machines[0]) {
      setTargetMachineId(machines[0].id);
    }
    setIsMountOpen(true);
  };

  const handleMountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetMachineId) return;
    await onInstallTemplate(targetMachineId, selectedTemplate.id, {
      customName: customAssemblyName || selectedTemplate.name,
      subSystem: selectedTemplate.defaultSubSystem,
      criticality: customCriticality,
      customSpecs,
    });
    setIsMountOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Row 1: Component & BOM Engineering KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-900/[0.06] rounded-[22px] p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Organes BOM Actifs
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#0369A1] tabular-nums">
              {stats.totalComponents}
            </span>
            <span className="text-xs font-semibold text-slate-500">tags IEC 81346</span>
          </div>
        </div>

        <div className="bg-white border border-slate-900/[0.06] rounded-[22px] p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Cœur Battant (Classe A)
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#BE123C] tabular-nums">
              {stats.classA}
            </span>
            <span className="text-xs font-semibold text-rose-700">organes critiques</span>
          </div>
        </div>

        <div className="bg-white border border-slate-900/[0.06] rounded-[22px] p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Modèles Plug &amp; Play
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#047857] tabular-nums">
              {stats.templatesCount}
            </span>
            <span className="text-xs font-semibold text-emerald-700">standards ISO</span>
          </div>
        </div>

        <div className="bg-white border border-slate-900/[0.06] rounded-[22px] p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Rétro-Ingénierie CM
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#B45309] tabular-nums">
              {stats.reverseDiscovered}
            </span>
            <span className="text-xs font-semibold text-amber-700">découvert(s) terrain</span>
          </div>
        </div>
      </div>

      {/* Section A: Bibliothèque de Modèles Standardisés (Plug & Play Assembly Templates) */}
      <div className="bg-white border border-slate-900/[0.06] rounded-[24px] p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#047857]" />
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Catalogue des Modèles d’Assemblages Standardisés (Plug &amp; Play + Héritage PM)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Sélectionnez un modèle standard pour le monter sur n’importe quelle machine du parc :
              il génère son Tag IEC 81346 et ses gammes préventives EN 13306.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              handleSelectTemplateForMount(ASSEMBLY_TEMPLATES[0].id);
              setIsMountOpen((prev) => !prev);
            }}
            className="min-h-[40px] px-4 py-1.5 rounded-full bg-[#047857] hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Monter un Assemblage sur une Machine</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {ASSEMBLY_TEMPLATES.map((tpl) => {
            const sysMeta = MACHINE_SUBSYSTEMS[tpl.defaultSubSystem];
            return (
              <div
                key={tpl.id}
                className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-mono text-[11px] font-extrabold px-2 py-0.5 rounded bg-[#0F172A] text-white">
                      {tpl.id}
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${sysMeta.badgeClass}`}
                    >
                      {sysMeta.code}
                    </span>
                  </div>

                  <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 leading-snug">
                    {tpl.name}
                  </h3>

                  <div className="text-[11px] text-slate-600 space-y-1">
                    <div>
                      <strong>Sous-organes ({tpl.defaultSubUnits.length}) :</strong>{' '}
                      {tpl.defaultSubUnits.slice(0, 2).join(' · ')}
                    </div>
                    <div className="font-mono text-[10.5px] text-[#047857] font-bold">
                      ✓ Hérite de {tpl.inheritedPmTasks.length} gamme(s) PM EN 13306 +{' '}
                      {tpl.defaultSparePartSkus.length} SKU(s) eCl@ss
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleSelectTemplateForMount(tpl.id)}
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-[#E0F2FE] border border-slate-300 hover:border-[#0369A1] text-slate-800 hover:text-[#0369A1] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Monter ce modèle sur une machine</span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Mount Template Modal/Drawer */}
        {isMountOpen && (
          <form
            onSubmit={handleMountSubmit}
            className="mt-3 rounded-2xl border-2 border-emerald-300 bg-emerald-50/40 p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-emerald-200 pb-2.5">
              <div className="text-xs sm:text-sm font-extrabold text-[#047857]">
                Installation Plug &amp; Play : {selectedTemplate.name}
              </div>
              <button
                type="button"
                onClick={() => setIsMountOpen(false)}
                className="text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Fermer
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Machine Cible *
                </label>
                <OneUISelect
                  id="bom-mount-target-machine"
                  ariaLabel="Machine cible pour le montage"
                  sheetTitle="Machine Cible"
                  value={targetMachineId}
                  options={targetMachineOptions}
                  onChange={setTargetMachineId}
                  size="sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Modèle Standard
                </label>
                <OneUISelect
                  id="bom-mount-template"
                  ariaLabel="Modèle standard Plug and Play"
                  sheetTitle="Modèle Standard ISO 14224"
                  value={selectedTemplateId}
                  options={templateSelectOptions}
                  onChange={handleSelectTemplateForMount}
                  size="sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Criticité ABC
                </label>
                <OneUISelect<CriticalityClass>
                  id="bom-mount-criticality"
                  ariaLabel="Criticité ABC de l'assemblage"
                  sheetTitle="Criticité ABC"
                  value={customCriticality}
                  options={criticalitySelectOptions}
                  onChange={setCustomCriticality}
                  size="sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="sm:col-span-2 lg:col-span-4">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Désignation fonctionnelle de l’assemblage
                </label>
                <input
                  type="text"
                  value={customAssemblyName}
                  onChange={(e) => setCustomAssemblyName(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900"
                />
              </div>

              {selectedTemplate.attributeFields.map((field) => (
                <div key={field.key}>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {field.label}
                  </label>
                  <input
                    type="text"
                    value={customSpecs[field.key] ?? field.defaultValue}
                    onChange={(e) =>
                      setCustomSpecs((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="submit"
                className="min-h-[40px] px-5 py-2 rounded-full bg-[#047857] hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Installer sur la Machine &amp; Générer Gammes PM</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Section B: Filter Bar for Installed & Discovered BOM Components */}
      <div className="bg-white border border-slate-900/[0.06] rounded-[24px] p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              Répertoire Global des Composants &amp; Arborescence BOM (IEC 81346)
            </h2>
            <p className="text-xs text-slate-500">
              Tous les assemblages installés ou découverts par rétro-ingénierie sur le parc
              machines.
            </p>
          </div>
          <span className="font-mono text-xs font-bold text-[#0369A1] bg-[#E0F2FE] px-3 py-1 rounded-full">
            {filteredComponents.length} / {allBomNodesWithMachine.length} composant(s)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher Tag (ELV06-PWR-CHR01), 380V, BFS..."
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
              id="bom-catalog-machine-filter"
              ariaLabel="Filtrer par machine"
              sheetTitle="Filtrer par Machine"
              value={machineFilter}
              options={machineFilterOptions}
              onChange={setMachineFilter}
              size="sm"
            />
          </div>

          <div className="lg:col-span-3">
            <OneUISelect
              id="bom-catalog-subsys-filter"
              ariaLabel="Filtrer par système fonctionnel IEC 81346"
              sheetTitle="Système Fonctionnel IEC 81346"
              value={subSystemFilter}
              options={subSystemFilterOptions}
              onChange={(v) => setSubSystemFilter(v as 'ALL' | MachineSubSystemCode)}
              size="sm"
            />
          </div>

          <div className="lg:col-span-2">
            <OneUISelect<'ALL' | CriticalityClass>
              id="bom-catalog-criticality-filter"
              ariaLabel="Filtrer par criticité ABC"
              sheetTitle="Criticité ABC"
              value={criticalityFilter}
              options={criticalityFilterOptions}
              onChange={setCriticalityFilter}
              size="sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {(
            [
              { key: 'ALL', label: 'Toutes origines' },
              { key: 'TEMPLATE', label: 'Modèles Standards ISO' },
              { key: 'REVERSE_CM', label: '⚡ Rétro-Ingénierie CM' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setSourceFilter(item.key)}
              className={`min-h-[32px] px-3 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                sourceFilter === item.key
                  ? 'bg-[#0F172A] border-[#0F172A] text-white'
                  : 'bg-[#F8FAFC] border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Component Cards List (LazyListBuilder / ListView.builder Pattern) */}
      <LazyListBuilder
        items={filteredComponents}
        getItemKey={({ node }) => node.id}
        initialBatchSize={20}
        batchIncrement={20}
        itemLabelSingular="composant BOM"
        itemLabelPlural="composants BOM"
        className="space-y-3"
        resetKey={`${searchQuery}|${machineFilter}|${subSystemFilter}|${criticalityFilter}|${sourceFilter}`}
        renderItem={({ machine, node }, idx) => {
          const sysMeta = MACHINE_SUBSYSTEMS[node.subSystem];
          const critMeta = CRITICALITY_BADGES[node.criticality];

          return (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                delay: computeBoundedStaggerDelay(idx, 20, 0.035, 0.2),
              }}
              className="bg-white border border-slate-900/[0.06] rounded-[24px] p-4 sm:p-5 shadow-xs space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-slate-100 pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-md bg-[#0369A1] text-white">
                      Tag IEC : {node.tag}
                    </span>
                    <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-[#E0F2FE] text-[#0369A1]">
                      {machine.code}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded border ${sysMeta.badgeClass}`}
                    >
                      {sysMeta.code} ({sysMeta.metaphor})
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${critMeta.className}`}
                    >
                      {critMeta.label}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {node.source === 'REVERSE_CM'
                        ? '⚡ Rétro-Ingénierie CM'
                        : 'Modèle Standard ISO'}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                    {node.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Équipement parent : <strong>{machine.name}</strong> ({machine.family})
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`font-mono text-xs font-bold px-2.5 py-1 rounded-xl border ${
                      node.failureCount > 0
                        ? 'bg-rose-50 text-[#BE123C] border-rose-200'
                        : 'bg-emerald-50 text-[#047857] border-emerald-200'
                    }`}
                  >
                    {node.failureCount} panne(s) ·{' '}
                    {Math.floor(node.cumulativeDowntimeMinutes / 60)}h
                    {String(node.cumulativeDowntimeMinutes % 60).padStart(2, '0')}m d’arrêt
                  </span>

                  <button
                    type="button"
                    onClick={() => onOpenMachineDossier(machine.id)}
                    className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#F2F4F7] hover:bg-slate-200/70 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#0369A1]" />
                    <span>Dossier {machine.code}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNewRecordForMachine(machine.id)}
                    className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>+ Fiche</span>
                  </button>
                </div>
              </div>

              {/* Nameplate Specs */}
              {Object.keys(node.nameplateSpecs).length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {Object.entries(node.nameplateSpecs).map(([k, v]) => (
                    <div
                      key={k}
                      className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 px-3 py-2"
                    >
                      <span className="block text-[10px] font-bold uppercase text-slate-500">
                        {k}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-900">{v}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Sub-units & Linked eCl@ss Spare Parts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
                <div>
                  <span className="block text-[11px] font-bold text-slate-600 mb-1">
                    Sous-organes &amp; Éléments fonctionnels ({node.subUnits.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {node.subUnits.map((su) => (
                      <span
                        key={su}
                        className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-slate-200 text-slate-800"
                      >
                        {su}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-bold text-slate-600 mb-1">
                    Pièces de Rechange Magasin eCl@ss associées ({node.linkedSparePartSkus.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {node.linkedSparePartSkus.map((sku) => {
                      const sp = sparePartsMap.get(sku);
                      return (
                        <span
                          key={sku}
                          className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#E0F2FE]/60 border border-sky-200 text-[#0369A1]"
                        >
                          {sku}{' '}
                          {sp ? `· ${sp.groupNoun} (${sp.designationSpecs})` : ''}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          );
        }}
      />
    </div>
  );
};

