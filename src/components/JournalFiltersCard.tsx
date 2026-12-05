import React from 'react';
import {
  BookOpen,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Wrench,
  X,
} from 'lucide-react';
import { RecordFilterCriteria, RecordStatus } from '../domain/types';
import { OneUISelect, SelectOption } from './OneUISelect';

interface JournalFiltersCardProps {
  filterCriteria: RecordFilterCriteria;
  onChangeFilters: React.Dispatch<React.SetStateAction<RecordFilterCriteria>>;
  onResetFilters: () => void;
  onOpenMobileFilters: () => void;
  totalRecordsCount: number;
  filteredCount: number;
  correctiveCount: number;
  preventiveCount: number;
  noteCount: number;
  activeAdvancedFilterCount: number;
  machinesCount: number;
  machineFilterOptions: ReadonlyArray<SelectOption>;
  familyFilterOptions: ReadonlyArray<SelectOption>;
  statusFilterOptions: ReadonlyArray<SelectOption<'ALL' | RecordStatus>>;
  monthFilterOptions: ReadonlyArray<SelectOption>;
}

export const JournalFiltersCard: React.FC<JournalFiltersCardProps> = ({
  filterCriteria,
  onChangeFilters,
  onResetFilters,
  onOpenMobileFilters,
  totalRecordsCount,
  filteredCount,
  correctiveCount,
  preventiveCount,
  noteCount,
  activeAdvancedFilterCount,
  machinesCount,
  machineFilterOptions,
  familyFilterOptions,
  statusFilterOptions,
  monthFilterOptions,
}) => {
  const activeMonth = filterCriteria.month || 'ALL';
  const hasAnyActiveFilter =
    filterCriteria.machineId !== 'ALL' ||
    filterCriteria.family !== 'ALL' ||
    filterCriteria.type !== 'ALL' ||
    filterCriteria.status !== 'ALL' ||
    activeMonth !== 'ALL' ||
    filterCriteria.searchQuery.trim() !== '';

  return (
    <div className="sticky top-[calc(env(safe-area-inset-top,0px)+118px)] sm:top-[calc(env(safe-area-inset-top,0px)+122px)] z-20 rounded-[26px] p-2.5 sm:p-3.5 bg-white/50 backdrop-blur-2xl backdrop-saturate-180 border border-white/95 ring-1 ring-slate-900/[0.08] shadow-[0_20px_44px_-10px_rgba(15,23,42,0.18),0_8px_18px_-6px_rgba(15,23,42,0.09),inset_0_1px_1px_rgba(255,255,255,0.98)] space-y-2.5 will-change-transform">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filterCriteria.searchQuery}
            onChange={(e) =>
              onChangeFilters((prev) => ({
                ...prev,
                searchQuery: e.target.value,
              }))
            }
            placeholder="Rechercher code (ELV-06), mois (Novembre), calibre (30A DC)..."
            aria-label="Rechercher dans les archives techniques"
            className="w-full min-h-[44px] rounded-full border border-white/90 ring-1 ring-slate-900/[0.07] bg-white/65 pl-10 pr-9 py-2 text-sm text-slate-900 placeholder:text-slate-500 shadow-[0_2px_6px_rgba(15,23,42,0.04),inset_0_1px_1px_rgba(255,255,255,0.9)] focus:bg-white/95 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 transition-colors"
          />
          {filterCriteria.searchQuery && (
            <button
              type="button"
              onClick={() =>
                onChangeFilters((prev) => ({ ...prev, searchQuery: '' }))
              }
              aria-label="Effacer la recherche"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenMobileFilters}
          aria-label="Ouvrir les filtres avancés"
          className={`md:hidden min-h-[44px] px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 active:scale-[0.97] transition-all cursor-pointer ${
            activeAdvancedFilterCount > 0
              ? 'bg-[#0369A1] border-[#0369A1] text-white shadow-[0_6px_14px_-3px_rgba(3,105,161,0.4)]'
              : 'bg-white/65 border-white/90 ring-1 ring-slate-900/[0.07] text-slate-800 shadow-[0_2px_6px_rgba(15,23,42,0.04)] hover:bg-white/90'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>
            Filtres
            {activeAdvancedFilterCount > 0 ? ` (${activeAdvancedFilterCount})` : ''}
          </span>
        </button>
      </div>

      <div
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        role="group"
        aria-label="Filtrer par catégorie d'entrée et période"
      >
        <button
          type="button"
          onClick={() => onChangeFilters((prev) => ({ ...prev, type: 'ALL' }))}
          className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all active:scale-[0.97] cursor-pointer ${
            filterCriteria.type === 'ALL'
              ? 'bg-[#0F172A] text-white shadow-[0_6px_14px_-3px_rgba(15,23,42,0.35)]'
              : 'bg-white/65 border border-white/90 ring-1 ring-slate-900/[0.06] text-slate-800 shadow-[0_2px_5px_rgba(15,23,42,0.04)] hover:bg-white/90'
          }`}
        >
          Toutes ({totalRecordsCount})
        </button>

        <button
          type="button"
          onClick={() =>
            onChangeFilters((prev) => ({
              ...prev,
              type: prev.type === 'corrective' ? 'ALL' : 'corrective',
            }))
          }
          className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all active:scale-[0.97] cursor-pointer ${
            filterCriteria.type === 'corrective'
              ? 'bg-[#BE123C] text-white shadow-[0_6px_14px_-3px_rgba(190,18,60,0.38)]'
              : 'bg-white/65 border border-white/90 ring-1 ring-slate-900/[0.06] text-[#BE123C] shadow-[0_2px_5px_rgba(15,23,42,0.04)] hover:bg-white/90'
          }`}
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>Interventions ({correctiveCount})</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onChangeFilters((prev) => ({
              ...prev,
              type: prev.type === 'preventive' ? 'ALL' : 'preventive',
            }))
          }
          className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all active:scale-[0.97] cursor-pointer ${
            filterCriteria.type === 'preventive'
              ? 'bg-[#047857] text-white shadow-[0_6px_14px_-3px_rgba(4,120,87,0.38)]'
              : 'bg-white/65 border border-white/90 ring-1 ring-slate-900/[0.06] text-[#047857] shadow-[0_2px_5px_rgba(15,23,42,0.04)] hover:bg-white/90'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Préventives ({preventiveCount})</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onChangeFilters((prev) => ({
              ...prev,
              type: prev.type === 'note' ? 'ALL' : 'note',
            }))
          }
          className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all active:scale-[0.97] cursor-pointer ${
            filterCriteria.type === 'note'
              ? 'bg-[#B45309] text-white shadow-[0_6px_14px_-3px_rgba(180,83,9,0.38)]'
              : 'bg-white/65 border border-white/90 ring-1 ring-slate-900/[0.06] text-[#B45309] shadow-[0_2px_5px_rgba(15,23,42,0.04)] hover:bg-white/90'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Notes / Astuces ({noteCount})</span>
        </button>
      </div>

      {/* Mobile inline Month Selector so mobile users can switch archive month without opening the modal */}
      <div className="md:hidden flex items-center gap-2 pt-1 border-t border-slate-900/[0.06]">
        <div className="flex-1">
          <OneUISelect
            id="mobile-inline-filter-month"
            ariaLabel="Filtrer par mois d'archive"
            sheetTitle="Mois d’Archive"
            value={activeMonth}
            options={monthFilterOptions}
            onChange={(val) =>
              onChangeFilters((prev) => ({ ...prev, month: val }))
            }
            variant="glass"
            size="sm"
          />
        </div>
        {hasAnyActiveFilter && (
          <button
            type="button"
            onClick={onResetFilters}
            className="min-h-[36px] px-3 rounded-full bg-white/75 border border-slate-900/10 text-xs font-bold text-[#0369A1] inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      <div className="hidden md:grid grid-cols-5 gap-2.5 pt-1.5 border-t border-slate-900/[0.06]">
        <OneUISelect
          id="filter-month"
          ariaLabel="Filtrer par mois d'archive"
          sheetTitle="Mois d’Archive"
          value={activeMonth}
          options={monthFilterOptions}
          onChange={(val) =>
            onChangeFilters((prev) => ({ ...prev, month: val }))
          }
          variant="glass"
          size="sm"
          minMenuWidth={230}
        />

        <OneUISelect
          id="filter-machine"
          ariaLabel="Filtrer par machine"
          sheetTitle="Filtrer par machine"
          value={filterCriteria.machineId}
          options={machineFilterOptions}
          onChange={(val) =>
            onChangeFilters((prev) => ({ ...prev, machineId: val }))
          }
          variant="glass"
          size="sm"
          searchable={machinesCount > 4}
          searchPlaceholder="Chercher un code (ELV-06)..."
          minMenuWidth={280}
        />

        <OneUISelect
          id="filter-family"
          ariaLabel="Filtrer par famille d’équipement"
          sheetTitle="Famille d’équipement"
          value={filterCriteria.family}
          options={familyFilterOptions}
          onChange={(val) =>
            onChangeFilters((prev) => ({ ...prev, family: val }))
          }
          variant="glass"
          size="sm"
          minMenuWidth={230}
        />

        <OneUISelect<'ALL' | RecordStatus>
          id="filter-status"
          ariaLabel="Filtrer par statut"
          sheetTitle="Statut équipement"
          value={filterCriteria.status}
          options={statusFilterOptions}
          onChange={(val) =>
            onChangeFilters((prev) => ({ ...prev, status: val }))
          }
          variant="glass"
          size="sm"
          minMenuWidth={220}
        />

        <div className="flex items-center justify-between px-2 text-xs">
          <span className="font-mono font-bold text-slate-700 tabular-nums">
            {filteredCount} résultat(s)
          </span>
          {hasAnyActiveFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="text-xs font-bold text-[#0369A1] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Réinitialiser</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
