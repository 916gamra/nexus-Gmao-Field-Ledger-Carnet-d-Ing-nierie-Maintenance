import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  Archive,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FilePlus2,
  FolderOpen,
  Lock,
  Printer,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { EngineeringRecord, Machine } from '../domain/types';
import {
  computeDashboardStats,
  formatDateFR,
  formatMinutesToDuration,
} from '../domain/ledgerLogic';
import {
  computeFleetReliabilityMetrics,
  computeParetoFailureAnalytics,
} from '../domain/isoCatalog';
import { RECORD_STATUS_TEXT_CLASSES, RECORD_TYPE_META } from '../domain/recordMeta';

interface DashboardViewProps {
  machines: ReadonlyArray<Machine>;
  records: ReadonlyArray<EngineeringRecord>;
  machineMap: ReadonlyMap<string, Machine>;
  onOpenArchiveMonth: (monthKey: string) => void;
  onOpenArchiveByType: (type: 'ALL' | 'corrective' | 'preventive' | 'note') => void;
  onOpenMachineDossier: (machineId: string) => void;
  onNewRecordForMachine: (machineId: string | null) => void;
  onOpenPrintModal: (record: EngineeringRecord) => void;
  onEditRecord: (record: EngineeringRecord) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  machines,
  records,
  machineMap,
  onOpenArchiveMonth,
  onOpenArchiveByType,
  onOpenMachineDossier,
  onNewRecordForMachine,
  onOpenPrintModal,
  onEditRecord,
}) => {
  const stats = useMemo(
    () => computeDashboardStats(machines, records),
    [machines, records]
  );

  const reliability = useMemo(
    () => computeFleetReliabilityMetrics(machines, records),
    [machines, records]
  );

  const pareto = useMemo(() => computeParetoFailureAnalytics(records), [records]);

  const maxMonthlyTotal = useMemo(
    () => Math.max(1, ...stats.monthlyBreakdown.map((m) => m.total)),
    [stats.monthlyBreakdown]
  );

  return (
    <div className="space-y-4">
      {/* Row 1: 4 Staggered Framer Motion Industrial KPI StatsCards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: Total Archives & LOTO Approvals */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={{ y: -3 }}
          transition={{ duration: 0.35, delay: 0.0, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => onOpenArchiveMonth('ALL')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenArchiveMonth('ALL');
            }
          }}
          className="bg-white/95 border border-slate-900/[0.06] rounded-[24px] p-4 shadow-[0_10px_26px_-8px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-3 cursor-pointer group"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Archives &amp; Rapports
              </p>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 mt-1">
                <h2 className="text-2xl xl:text-[26px] font-extrabold font-mono text-slate-900 tabular-nums whitespace-nowrap">
                  {stats.totalRecords}
                </h2>
                <span className="text-xs font-semibold text-slate-500">
                  fiches indexées
                </span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-[#E0F2FE] text-[#0369A1] flex items-center justify-center shrink-0">
              <Archive className="w-5 h-5" />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-900/[0.05] text-xs">
            <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
              <Lock className="w-3.5 h-3.5" />
              <span>{stats.approvedCount} approuvé(s) LOTO</span>
            </span>
            <span className="inline-flex items-center gap-0.5 font-bold text-[#0369A1] group-hover:translate-x-0.5 transition-transform">
              <span>Explorer</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </motion.div>

        {/* Card 2: Fleet Operational Availability */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={{ y: -3 }}
          transition={{ duration: 0.35, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white/95 border border-slate-900/[0.06] rounded-[24px] p-4 shadow-[0_10px_26px_-8px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Disponibilité Parc
              </p>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 mt-1">
                <h2 className="text-2xl xl:text-[26px] font-extrabold font-mono text-slate-900 tabular-nums whitespace-nowrap">
                  {stats.operationalMachinesCount}/{stats.totalMachines}
                </h2>
                <span className="text-xs font-semibold text-emerald-700">
                  opérationnelles
                </span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-900/[0.05] text-xs">
            {stats.surveillanceCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 font-bold text-[#B45309]">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>{stats.surveillanceCount} sous surveillance</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Aucune alerte critique</span>
              </span>
            )}
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {stats.waitingPartsCount} att. pièce
            </span>
          </div>
        </motion.div>

        {/* Card 3: Asset Downtime vs Effective Work Hours */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={{ y: -3 }}
          transition={{ duration: 0.35, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white/95 border border-slate-900/[0.06] rounded-[24px] p-4 shadow-[0_10px_26px_-8px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Arrêt Équipement Cumulé
              </p>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 mt-1">
                <h2 className="text-2xl xl:text-[26px] font-extrabold font-mono text-slate-900 tabular-nums whitespace-nowrap">
                  {stats.totalDowntimeFormatted}
                </h2>
                <span className="text-xs font-semibold text-rose-700">
                  immobilisation
                </span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-rose-50 text-[#BE123C] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-900/[0.05] text-xs">
            <span className="text-slate-600 font-medium">Travail effectif :</span>
            <span className="font-mono font-extrabold text-[#0369A1] tabular-nums">
              {stats.totalWorkDurationFormatted}
            </span>
          </div>
        </motion.div>

        {/* Card 4: Preventive vs Corrective Ratio */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={{ y: -3 }}
          transition={{ duration: 0.35, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white/95 border border-slate-900/[0.06] rounded-[24px] p-4 shadow-[0_10px_26px_-8px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Ratio Préventif / Curatif
              </p>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 mt-1">
                <h2 className="text-2xl xl:text-[26px] font-extrabold font-mono text-slate-900 tabular-nums whitespace-nowrap">
                  {stats.preventiveRatioPercent}%
                </h2>
                <span className="text-xs font-semibold text-emerald-700">
                  préventif
                </span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-[#B45309] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="flex items-center justify-between gap-1 pt-2 border-t border-slate-900/[0.05] text-[11px] font-bold">
            <button
              type="button"
              onClick={() => onOpenArchiveByType('corrective')}
              className="text-[#BE123C] hover:underline cursor-pointer"
            >
              {stats.correctiveCount} Curatif
            </button>
            <span className="text-slate-300">·</span>
            <button
              type="button"
              onClick={() => onOpenArchiveByType('preventive')}
              className="text-[#047857] hover:underline cursor-pointer"
            >
              {stats.preventiveCount} Préventif
            </button>
            <span className="text-slate-300">·</span>
            <button
              type="button"
              onClick={() => onOpenArchiveByType('note')}
              className="text-[#B45309] hover:underline cursor-pointer"
            >
              {stats.noteCount} Note(s)
            </button>
          </div>
        </motion.div>
      </div>

      {/* Row 1.5: Ingénierie de Fiabilité ISO 14224 (MTTR, MTBF, Criticité A & Boucle Auto-PM) */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="bg-white/95 border border-slate-900/[0.06] rounded-[26px] p-4 sm:p-5 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.08)] space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-extrabold px-2.5 py-0.5 rounded-md bg-[#0F172A] text-white">
                ISO 14224 · IEC 81346 · EN 13306
              </span>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                Ingénierie de Fiabilité &amp; Boucle de Rétroaction Préventive (Auto-PM)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Calcul automatique du MTTR, MTBF, escalade de criticité ABC (Cœur Battant) et
              recommandations préventives issues des pannes curatives.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-[#BE123C] font-extrabold">
              MTTR Parc : {reliability.fleetMttrFormatted}
            </span>
            <span className="px-3 py-1 rounded-full bg-[#E0F2FE] border border-sky-200 text-[#0369A1] font-extrabold">
              MTBF Moyen :{' '}
              {reliability.fleetMtbfDays !== null
                ? `${reliability.fleetMtbfDays} jours`
                : 'N/A (<2 pannes)'}
            </span>
            <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-[#B45309] font-extrabold">
              {reliability.totalCriticalANodes} Organes Classe A (Cœur Battant)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {reliability.machineMetrics.map((m) => (
            <div
              key={m.machineId}
              className="rounded-2xl border border-slate-200/90 bg-[#F8FAFC] p-3.5 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenMachineDossier(m.machineId)}
                    className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#0369A1] text-white hover:bg-[#0284C7] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {m.machineCode} · BOM
                  </button>
                  <span className="font-mono text-[11px] font-bold text-slate-700 whitespace-nowrap tabular-nums">
                    MTTR: {m.mttrFormatted} · MTBF:{' '}
                    {m.mtbfDays !== null ? `${m.mtbfDays}j` : 'N/A'}
                  </span>
                </div>
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                  {m.machineName}
                </h3>
                {m.autoPmRecommendation ? (
                  <p className="text-[11px] text-[#B45309] bg-amber-50/90 border border-amber-200/80 rounded-xl p-2 leading-snug font-medium">
                    ⚡ {m.autoPmRecommendation}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#047857] bg-emerald-50/80 border border-emerald-200/70 rounded-xl p-2 leading-snug font-medium">
                    ✓ Aucun arrêt curatif critique — Gammes préventives EN 13306 nominales.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/70 text-[11px]">
                <span className="font-mono font-bold text-slate-600">
                  {m.criticalAComponentsCount} assemblage(s) Classe A
                </span>
                <button
                  type="button"
                  onClick={() => onOpenMachineDossier(m.machineId)}
                  className="font-bold text-[#0369A1] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <span>Ouvrir BOM &amp; PM</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Analyse de Pareto ISO 14224 (Pilier 6 : Modes & Causes Racines 80/20) */}
        {(pareto.failureModes.length > 0 || pareto.failureCauses.length > 0) && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                  <BarChart3 className="w-3.5 h-3.5 text-[#BE123C]" />
                  <span>Pareto ISO 14224 — Modes de Défaillance</span>
                </div>
                <span className="font-mono text-[10px] font-bold text-slate-500">
                  {pareto.totalTaggedRcaRows} occurrence(s)
                </span>
              </div>
              <div className="space-y-2">
                {pareto.failureModes.slice(0, 4).map((item) => (
                  <div key={item.code} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono font-extrabold px-1.5 py-0.5 rounded bg-rose-100 text-[#BE123C] shrink-0">
                          {item.code}
                        </span>
                        <span className="font-semibold text-slate-800 truncate">
                          {item.label}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-slate-700 shrink-0 tabular-nums">
                        {item.count}× · {formatMinutesToDuration(item.downtimeMinutes)} (
                        {item.sharePercent}% · Cum. {item.cumulativePercent}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#BE123C]"
                        style={{ width: `${Math.max(8, item.sharePercent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                  <BarChart3 className="w-3.5 h-3.5 text-[#B45309]" />
                  <span>Pareto ISO 14224 — Causes Racines</span>
                </div>
                <span className="font-mono text-[10px] font-bold text-slate-500">
                  Règle 80/20
                </span>
              </div>
              <div className="space-y-2">
                {pareto.failureCauses.slice(0, 4).map((item) => (
                  <div key={item.code} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono font-extrabold px-1.5 py-0.5 rounded bg-amber-100 text-[#B45309] shrink-0">
                          {item.code}
                        </span>
                        <span className="font-semibold text-slate-800 truncate">
                          {item.label}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-slate-700 shrink-0 tabular-nums">
                        {item.count}× · {formatMinutesToDuration(item.downtimeMinutes)} (
                        {item.sharePercent}% · Cum. {item.cumulativePercent}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#B45309]"
                        style={{ width: `${Math.max(8, item.sharePercent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </motion.section>

      {/* Row 2: Monthly Archives Navigation + Equipment Fleet Health */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column (5 cols): Archives Mensuelles & Répartition */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-5 bg-white/95 border border-slate-900/[0.06] rounded-[26px] p-4 sm:p-5 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#0369A1]" />
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                  Archives Mensuelles
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenArchiveMonth('ALL')}
                className="text-xs font-bold text-[#0369A1] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Tout l’archive ({stats.totalRecords})</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Accès rapide aux rapports indexés par mois pour éviter le défilement sur de grands
              volumes d’interventions.
            </p>

            <div className="space-y-2.5 pt-1">
              {stats.monthlyBreakdown.map((m) => {
                const barWidthPercent = Math.max(12, Math.round((m.total / maxMonthlyTotal) * 100));
                return (
                  <button
                    key={m.monthKey}
                    type="button"
                    onClick={() => onOpenArchiveMonth(m.monthKey)}
                    className="w-full text-left rounded-[18px] p-3 bg-[#F8FAFC] hover:bg-[#E0F2FE]/45 border border-slate-900/[0.06] transition-all group cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-slate-900/[0.07] text-[#0369A1] tabular-nums">
                          {m.monthKey}
                        </span>
                        <span className="text-xs sm:text-sm font-extrabold text-slate-900 group-hover:text-[#0369A1] transition-colors">
                          {m.label}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-extrabold text-slate-800 tabular-nums">
                        {m.total} fiche(s)
                      </span>
                    </div>

                    {/* Visual Proportion Bar */}
                    <div className="w-full h-2 rounded-full bg-slate-200/70 overflow-hidden mb-2">
                      <div
                        className="h-full rounded-full bg-[#0369A1] transition-all duration-500"
                        style={{ width: `${barWidthPercent}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <div className="flex items-center gap-2.5">
                        {m.corrective > 0 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#BE123C]">
                            <Wrench className="w-3 h-3" />
                            <span>{m.corrective} cur.</span>
                          </span>
                        )}
                        {m.preventive > 0 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#047857]">
                            <ShieldCheck className="w-3 h-3" />
                            <span>{m.preventive} prév.</span>
                          </span>
                        )}
                        {m.note > 0 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#B45309]">
                            <BookOpen className="w-3 h-3" />
                            <span>{m.note} note</span>
                          </span>
                        )}
                      </div>
                      <span className="font-bold text-[#0369A1] inline-flex items-center gap-0.5">
                        <span>Ouvrir le mois</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-900/[0.06] flex items-center justify-between text-xs text-slate-500">
            <span>Pagination intelligente active (20 rapports/lot)</span>
            <span className="font-mono font-bold text-slate-700">
              {stats.monthlyBreakdown.length} mois actif(s)
            </span>
          </div>
        </motion.section>

        {/* Right Column (7 cols): État de Santé du Parc Machines */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-7 bg-white/95 border border-slate-900/[0.06] rounded-[26px] p-4 sm:p-5 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.08)] space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                État de Santé &amp; Sollicitation du Parc Machines
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Suivi opérationnel par équipement, dernier statut connu et accès direct au dossier.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNewRecordForMachine(null)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#0369A1] hover:bg-[#0284C7] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Nouveau Rapport</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {stats.machineActivity.map((item) => {
              const statusTextClass =
                RECORD_STATUS_TEXT_CLASSES[item.latestStatus] ||
                RECORD_STATUS_TEXT_CLASSES['Opérationnel'];

              return (
                <div
                  key={item.machine.id}
                  className="rounded-[20px] p-3.5 bg-[#F8FAFC] border border-slate-900/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-lg bg-[#E0F2FE] text-[#0369A1]">
                        {item.machine.code}
                      </span>
                      <h3 className="text-sm font-extrabold text-slate-900 truncate">
                        {item.machine.name}
                      </h3>
                      <span className={`text-xs font-bold ${statusTextClass}`}>
                        · {item.latestStatus}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>{item.machine.family}</span>
                      {item.machine.zone && <span>· {item.machine.zone}</span>}
                      {item.lastDate && (
                        <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                          · Dernière entrée : {formatDateFR(item.lastDate)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-bold">
                      <span className="px-2 py-0.5 rounded-md bg-white border border-slate-900/[0.06] text-slate-700 font-mono">
                        Total : {item.totalRecords}
                      </span>
                      <span className="text-[#BE123C]">{item.correctiveCount} curatif(s)</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-[#047857]">{item.preventiveCount} préventif(s)</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-[#B45309]">{item.noteCount} note(s)</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenMachineDossier(item.machine.id)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white border border-slate-900/15 hover:border-[#0369A1] text-slate-800 hover:text-[#0369A1] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[#0369A1]" />
                      <span>Dossier ({item.totalRecords})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNewRecordForMachine(item.machine.id)}
                      aria-label={`Nouvelle entrée pour ${item.machine.code}`}
                      title={`Nouvelle entrée sur ${item.machine.code}`}
                      className="min-h-[38px] px-3 py-1.5 rounded-full bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      <span>+ Fiche</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.section>
      </div>

      {/* Row 3: Dernières Interventions & Rapports Récents */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="bg-white/95 border border-slate-900/[0.06] rounded-[26px] p-4 sm:p-5 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.08)] space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
              Derniers Rapports &amp; Notes Techniques
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Aperçu rapide des dernières fiches enregistrées avant archivage mensuel.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenArchiveMonth('ALL')}
            className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#F8FAFC] border border-slate-900/10 hover:border-[#0369A1] text-xs font-bold text-[#0369A1] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Ouvrir les Archives ({stats.totalRecords})</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {stats.recentRecords.map((rec) => {
            const machine = machineMap.get(rec.machineId);
            const typeMeta = RECORD_TYPE_META[rec.type];
            const statusTextClass =
              RECORD_STATUS_TEXT_CLASSES[rec.status] ||
              RECORD_STATUS_TEXT_CLASSES['Opérationnel'];

            return (
              <div
                key={rec.id}
                className="rounded-[20px] p-3.5 bg-[#F8FAFC] border border-slate-900/[0.06] flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-extrabold text-[#0369A1]">
                        {machine ? machine.code : 'N/A'}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className={`font-bold ${typeMeta.colorClass}`}>
                        {typeMeta.shortLabel}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {formatDateFR(rec.date)}
                      </span>
                    </div>
                    <span className={`font-bold ${statusTextClass}`}>{rec.status}</span>
                  </div>

                  <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 line-clamp-2 leading-snug">
                    {rec.title}
                  </h3>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-900/[0.05]">
                  <span className="font-mono text-[11px] text-slate-500">
                    {rec.refNumber}
                    {rec.isApproved ? ' · Verrouillé' : ''}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenPrintModal(rec)}
                      className="min-h-[32px] px-2.5 py-1 rounded-full bg-[#0369A1] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3 h-3" />
                      <span>PDF A4</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditRecord(rec)}
                      className="min-h-[32px] px-2.5 py-1 rounded-full bg-white border border-slate-900/10 text-slate-700 hover:text-slate-900 text-[11px] font-bold cursor-pointer"
                    >
                      {rec.isApproved ? 'Révision' : 'Ouvrir'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </motion.section>
    </div>
  );
};
