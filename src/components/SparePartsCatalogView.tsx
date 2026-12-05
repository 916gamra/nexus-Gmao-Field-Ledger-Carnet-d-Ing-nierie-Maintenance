import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Boxes,
  Layers,
  Minus,
  PackagePlus,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CriticalityClass,
  Machine,
  SparePartCatalogueItem,
  SparePartDomainPrefix,
} from '../domain/types';
import { buildCanonicalShortDescription } from '../domain/isoCatalog';
import { computeBoundedStaggerDelay } from '../domain/lazyListLogic';
import { LazyListBuilder } from './LazyListBuilder';
import { OneUISelect, SelectOption } from './OneUISelect';


interface SparePartsCatalogViewProps {
  spareParts: ReadonlyArray<SparePartCatalogueItem>;
  machines: ReadonlyArray<Machine>;
  onAddSparePart: (draft: {
    domainPrefix: SparePartDomainPrefix;
    groupNoun: string;
    typeModifier: string;
    designationSpecs: string;
    oemStandard?: string;
    stockQty?: number;
    reorderPoint?: number;
    criticality?: CriticalityClass;
    linkedMachineTag?: string;
  }) => SparePartCatalogueItem;
  onUpdateSparePartStock: (sku: string, delta: number) => void;
  onOpenMachineDossier: (machineId: string) => void;
}

const DOMAIN_META: Record<
  SparePartDomainPrefix,
  { code: SparePartDomainPrefix; label: string; badgeClass: string }
> = {
  '10': {
    code: '10',
    label: '10-xx · Mécanique & Cinématique',
    badgeClass: 'bg-amber-50 text-[#B45309] border-amber-200',
  },
  '20': {
    code: '20',
    label: '20-xx · Électrique & Automatisme',
    badgeClass: 'bg-sky-50 text-[#0369A1] border-sky-200',
  },
  '30': {
    code: '30',
    label: '30-xx · Hydraulique & Pneumatique',
    badgeClass: 'bg-rose-50 text-[#BE123C] border-rose-200',
  },
};

export const SparePartsCatalogView: React.FC<SparePartsCatalogViewProps> = ({
  spareParts,
  machines,
  onAddSparePart,
  onUpdateSparePartStock,
  onOpenMachineDossier,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState<'ALL' | SparePartDomainPrefix>('ALL');
  const [criticalityFilter, setCriticalityFilter] = useState<'ALL' | CriticalityClass>('ALL');
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // 4-Layer Noun-Modifier Form State
  const [spDomain, setSpDomain] = useState<SparePartDomainPrefix>('10');
  const [spGroupNoun, setSpGroupNoun] = useState('COURROIE');
  const [spTypeModifier, setSpTypeModifier] = useState('TRAPEZOIDALE');
  const [spDesignation, setSpDesignation] = useState('');
  const [spOem, setSpOem] = useState('');
  const [spStock, setSpStock] = useState(4);
  const [spReorder, setSpReorder] = useState(2);
  const [spCrit, setSpCrit] = useState<CriticalityClass>('A');
  const [spLinkedTag, setSpLinkedTag] = useState('');

  const availableMachineTags = useMemo(() => {
    const tags: Array<{ tag: string; machineId: string; machineCode: string; nodeName: string }> =
      [];
    for (const m of machines) {
      for (const n of m.bomNodes || []) {
        tags.push({
          tag: n.tag,
          machineId: m.id,
          machineCode: m.code,
          nodeName: n.name,
        });
      }
    }
    return tags;
  }, [machines]);

  const domainSelectOptions = useMemo<SelectOption<SparePartDomainPrefix>[]>(
    () => [
      { value: '10', badge: '10-xx', label: 'Mécanique (Roulement, Courroie)' },
      { value: '20', badge: '20-xx', label: 'Électrique & Auto (Fusible, Relais)' },
      { value: '30', badge: '30-xx', label: 'Hydraulique & Pneum. (Filtre, BFS)' },
    ],
    []
  );

  const domainFilterOptions = useMemo<SelectOption<'ALL' | SparePartDomainPrefix>[]>(
    () => [
      { value: 'ALL', label: 'Tous domaines' },
      { value: '10', badge: '10-xx', label: 'Mécanique' },
      { value: '20', badge: '20-xx', label: 'Électrique' },
      { value: '30', badge: '30-xx', label: 'Hydraulique' },
    ],
    []
  );

  const criticalitySelectOptions = useMemo<SelectOption<CriticalityClass>[]>(
    () => [
      { value: 'A', badge: 'A', label: 'Classe A · Critique (Rupture = Arrêt)' },
      { value: 'B', badge: 'B', label: 'Classe B · Essentiel' },
      { value: 'C', badge: 'C', label: 'Classe C · Consommable courant' },
    ],
    []
  );

  const criticalityFilterOptions = useMemo<SelectOption<'ALL' | CriticalityClass>[]>(
    () => [
      { value: 'ALL', label: 'Toutes criticités' },
      { value: 'A', badge: 'A', label: 'Classe A' },
      { value: 'B', badge: 'B', label: 'Classe B' },
      { value: 'C', badge: 'C', label: 'Classe C' },
    ],
    []
  );

  const linkedTagOptions = useMemo<SelectOption[]>(
    () => [
      { value: '', label: '— Général / Multi-machines —' },
      ...availableMachineTags.map((item) => ({
        value: item.tag,
        badge: item.machineCode,
        label: item.tag,
        subtitle: item.nodeName,
      })),
    ],
    [availableMachineTags]
  );

  const stats = useMemo(() => {
    let classACount = 0;
    let lowStockCount = 0;
    let totalUnits = 0;
    for (const sp of spareParts) {
      if (sp.criticality === 'A') classACount++;
      if (sp.stockQty <= sp.reorderPoint) lowStockCount++;
      totalUnits += sp.stockQty;
    }
    return {
      totalSkus: spareParts.length,
      classACount,
      lowStockCount,
      totalUnits,
    };
  }, [spareParts]);

  const filteredParts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return spareParts.filter((sp) => {
      if (domainFilter !== 'ALL' && sp.domainPrefix !== domainFilter) return false;
      if (criticalityFilter !== 'ALL' && sp.criticality !== criticalityFilter) return false;
      if (onlyLowStock && sp.stockQty > sp.reorderPoint) return false;
      if (!q) return true;

      return (
        sp.sku.toLowerCase().includes(q) ||
        sp.shortDescription.toLowerCase().includes(q) ||
        sp.warehouseBin.toLowerCase().includes(q) ||
        sp.oemStandard.toLowerCase().includes(q) ||
        sp.linkedMachineTags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [spareParts, searchQuery, domainFilter, criticalityFilter, onlyLowStock]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!spGroupNoun.trim() || !spTypeModifier.trim() || !spDesignation.trim()) return;
    onAddSparePart({
      domainPrefix: spDomain,
      groupNoun: spGroupNoun,
      typeModifier: spTypeModifier,
      designationSpecs: spDesignation,
      oemStandard: spOem || 'ISO / DIN STD',
      stockQty: spStock,
      reorderPoint: spReorder,
      criticality: spCrit,
      linkedMachineTag: spLinkedTag || undefined,
    });
    setSpDesignation('');
    setSpOem('');
  };

  return (
    <div className="space-y-4">
      {/* Row 1: Warehouse KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-900/[0.06] rounded-[22px] p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Références SKU eCl@ss
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#0369A1] tabular-nums">
              {stats.totalSkus}
            </span>
            <span className="text-xs font-semibold text-slate-500">articles codifiés</span>
          </div>
        </div>

        <div className="bg-white border border-slate-900/[0.06] rounded-[22px] p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Pièces Critiques Classe A
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#BE123C] tabular-nums">
              {stats.classACount}
            </span>
            <span className="text-xs font-semibold text-rose-700">zéro rupture tolérée</span>
          </div>
        </div>

        <div className="bg-white border border-slate-900/[0.06] rounded-[22px] p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Alertes Réapprovisionnement
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span
              className={`font-mono text-2xl sm:text-3xl font-extrabold tabular-nums ${
                stats.lowStockCount > 0 ? 'text-[#B45309]' : 'text-[#047857]'
              }`}
            >
              {stats.lowStockCount}
            </span>
            <span className="text-xs font-semibold text-slate-500">sous seuil min</span>
          </div>
        </div>

        <div className="bg-white border border-slate-900/[0.06] rounded-[22px] p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Unités Totales en Stock
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#047857] tabular-nums">
              {stats.totalUnits}
            </span>
            <span className="text-xs font-semibold text-emerald-700">pièces disponibles</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 5 Cols: 4-Layer Noun-Modifier Spare Part Codifier */}
        <form
          onSubmit={handleCreateSubmit}
          className="lg:col-span-5 bg-white border border-slate-900/[0.06] rounded-[24px] p-4 sm:p-5 shadow-xs space-y-3.5"
        >
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-[#047857] flex items-center justify-center shrink-0">
              <PackagePlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Codificateur Magasin 4 Couches (eCl@ss / ISO 8000)
              </h2>
              <p className="text-[11px] text-slate-500">
                1. Groupe (Noun) → 2. Type (Modifier) → 3. Désignation (Specs) → 4. Réf. OEM
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 px-3.5 py-2.5 text-xs space-y-0.5">
            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#047857]">
              Description Canonique ISO 8000 (Auto-générée)
            </span>
            <div className="font-mono font-bold text-slate-900 break-words">
              {buildCanonicalShortDescription(
                spGroupNoun || 'GROUPE',
                spTypeModifier || 'TYPE',
                spDesignation || 'SPECS',
                spOem
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Domaine Technique (Préfixe SKU)
              </label>
              <OneUISelect<SparePartDomainPrefix>
                id="spares-create-domain"
                ariaLabel="Domaine technique SKU"
                sheetTitle="Domaine Technique (Préfixe SKU)"
                value={spDomain}
                options={domainSelectOptions}
                onChange={setSpDomain}
                size="sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Criticité Stock ABC
              </label>
              <OneUISelect<CriticalityClass>
                id="spares-create-crit"
                ariaLabel="Criticité stock ABC"
                sheetTitle="Criticité Stock ABC"
                value={spCrit}
                options={criticalitySelectOptions}
                onChange={setSpCrit}
                size="sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                1. Groupe / Nom de Base (Noun) *
              </label>
              <input
                type="text"
                required
                value={spGroupNoun}
                onChange={(e) => setSpGroupNoun(e.target.value.toUpperCase())}
                placeholder="Ex: COURROIE, ROULEMENT, FUSIBLE"
                className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                2. Type / Sous-famille (Modifier) *
              </label>
              <input
                type="text"
                required
                value={spTypeModifier}
                onChange={(e) => setSpTypeModifier(e.target.value.toUpperCase())}
                placeholder="Ex: TRAPEZOIDALE, A BILLES, DC FORME U"
                className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                3. Désignation Technique Exacte (Dimensions, Calibre, Profil) *
              </label>
              <input
                type="text"
                required
                value={spDesignation}
                onChange={(e) => setSpDesignation(e.target.value)}
                placeholder="Ex: PROFIL A - 13x8mm - L:940mm (A37) ou 6205-2RS"
                className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                4. Réf. Constructeur / Norme DIN-ISO
              </label>
              <input
                type="text"
                value={spOem}
                onChange={(e) => setSpOem(e.target.value)}
                placeholder="Ex: GATES A37 / SKF / DIN 43560"
                className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Rattacher à un Tag Assemblage IEC 81346
              </label>
              <OneUISelect
                id="spares-create-linked-tag"
                ariaLabel="Tag assemblage IEC 81346 rattaché"
                sheetTitle="Tag Assemblage IEC 81346"
                value={spLinkedTag}
                options={linkedTagOptions}
                onChange={setSpLinkedTag}
                size="sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Quantité Stock Initial
              </label>
              <input
                type="number"
                min={0}
                value={spStock}
                onChange={(e) => setSpStock(Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 font-mono text-xs font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Seuil d’Alerte (Min / Reorder)
              </label>
              <input
                type="number"
                min={1}
                value={spReorder}
                onChange={(e) => setSpReorder(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 font-mono text-xs font-bold text-slate-900"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] px-5 py-2.5 rounded-full bg-[#047857] hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Générer Code SKU 8 Chiffres &amp; Ajouter au Magasin</span>
          </button>
        </form>

        {/* Right 7 Cols: Searchable eCl@ss Spare Parts Catalogue */}
        <div className="lg:col-span-7 space-y-3">
          <div className="bg-white border border-slate-900/[0.06] rounded-[24px] p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Boxes className="w-4 h-4 text-[#047857]" />
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                    Catalogue Magasin &amp; Casiers (Zone - Rack - Bin)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Ajustement direct des entrées/sorties magasin et traçabilité vers les machines.
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-bold text-[#047857] bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                {filteredParts.length} / {spareParts.length} SKUs
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-4 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher COURROIE, 6205-2RS, 20-04-0001..."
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

              <div className="sm:col-span-3">
                <OneUISelect<'ALL' | SparePartDomainPrefix>
                  id="spares-filter-domain"
                  ariaLabel="Filtrer par domaine technique"
                  sheetTitle="Domaine Technique"
                  value={domainFilter}
                  options={domainFilterOptions}
                  onChange={setDomainFilter}
                  size="sm"
                />
              </div>

              <div className="sm:col-span-2">
                <OneUISelect<'ALL' | CriticalityClass>
                  id="spares-filter-criticality"
                  ariaLabel="Filtrer par criticité stock ABC"
                  sheetTitle="Criticité ABC"
                  value={criticalityFilter}
                  options={criticalityFilterOptions}
                  onChange={setCriticalityFilter}
                  size="sm"
                />
              </div>

              <div className="sm:col-span-3">
                <button
                  type="button"
                  onClick={() => setOnlyLowStock((prev) => !prev)}
                  className={`w-full min-h-[40px] px-3 rounded-full border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    onlyLowStock
                      ? 'bg-rose-50 border-rose-300 text-[#BE123C]'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Sous seuil ({stats.lowStockCount})</span>
                </button>
              </div>
            </div>
          </div>

          <LazyListBuilder
            items={filteredParts}
            getItemKey={(sp) => sp.sku}
            initialBatchSize={20}
            batchIncrement={20}
            itemLabelSingular="référence SKU"
            itemLabelPlural="références SKUs"
            className="space-y-2.5"
            resetKey={`${searchQuery}|${domainFilter}|${criticalityFilter}|${onlyLowStock}`}
            renderItem={(sp, idx) => {
              const domMeta = DOMAIN_META[sp.domainPrefix];
              const isLow = sp.stockQty <= sp.reorderPoint;

              return (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.25,
                    delay: computeBoundedStaggerDelay(idx, 20, 0.03, 0.18),
                  }}
                  className="bg-white border border-slate-900/[0.06] rounded-[22px] p-4 shadow-xs space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#0F172A] text-white">
                        SKU : {sp.sku}
                      </span>
                      <span
                        className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded border ${domMeta.badgeClass}`}
                      >
                        {sp.groupNoun} → {sp.typeModifier}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          sp.criticality === 'A'
                            ? 'bg-rose-100 text-[#BE123C]'
                            : sp.criticality === 'B'
                            ? 'bg-amber-100 text-[#B45309]'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        Criticité {sp.criticality}
                      </span>
                    </div>

                    {/* Interactive Stock Counter (+ / -) */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateSparePartStock(sp.sku, -1)}
                        aria-label={`Sortie stock ${sp.sku}`}
                        title="Sortie magasin (-1)"
                        className="w-7 h-7 rounded-full bg-slate-100 hover:bg-rose-100 text-slate-700 hover:text-[#BE123C] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>

                      <span
                        className={`font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg border ${
                          isLow
                            ? 'bg-rose-50 text-[#BE123C] border-rose-200'
                            : 'bg-emerald-50 text-[#047857] border-emerald-200'
                        }`}
                      >
                        Stock : {sp.stockQty} (Min: {sp.reorderPoint})
                      </span>

                      <button
                        type="button"
                        onClick={() => onUpdateSparePartStock(sp.sku, 1)}
                        aria-label={`Entrée stock ${sp.sku}`}
                        title="Entrée magasin (+1)"
                        className="w-7 h-7 rounded-full bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-[#047857] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* 4-Layer Breakdown Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-2.5 text-xs">
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-500">
                        1. Groupe (Noun)
                      </span>
                      <span className="font-mono font-bold text-slate-900">{sp.groupNoun}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-500">
                        2. Type (Modifier)
                      </span>
                      <span className="font-mono font-bold text-slate-900">{sp.typeModifier}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-500">
                        3. Désignation (Specs)
                      </span>
                      <span className="font-mono font-bold text-[#0369A1]">
                        {sp.designationSpecs}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-500">
                        4. Réf. OEM / Norme
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        {sp.oemStandard}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-slate-500">
                    <span className="font-mono font-semibold text-slate-700">
                      📍 Casier : {sp.warehouseBin}
                    </span>

                    {sp.linkedMachineTags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <Layers className="w-3.5 h-3.5 text-[#0369A1]" />
                        {sp.linkedMachineTags.map((tag) => {
                          const matchedM = availableMachineTags.find((t) => t.tag === tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                matchedM ? onOpenMachineDossier(matchedM.machineId) : undefined
                              }
                              className="font-mono font-bold px-2 py-0.5 rounded bg-[#E0F2FE] text-[#0369A1] hover:underline cursor-pointer"
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            }}
          />
        </div>
      </div>
    </div>
  );
};

