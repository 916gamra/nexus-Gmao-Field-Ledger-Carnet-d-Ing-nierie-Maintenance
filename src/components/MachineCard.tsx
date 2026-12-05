import React from 'react';
import { motion } from 'motion/react';
import { Edit3, FolderOpen, Plus, Trash2 } from 'lucide-react';
import { Machine } from '../domain/types';

interface MachineCardProps {
  machine: Machine;
  recordsCount: number;
  lastDate: string | null;
  index?: number;
  onOpenDossier: (machineId: string) => void;
  onNewRecord: (machineId: string) => void;
  onEdit: (machine: Machine) => void;
  onDelete: (machine: Machine) => void;
}

export const MachineCard: React.FC<MachineCardProps> = ({
  machine,
  recordsCount,
  lastDate,
  index = 0,
  onOpenDossier,
  onNewRecord,
  onEdit,
  onDelete,
}) => {
  const staggerDelay = Math.min(index * 0.05, 0.35);

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{
        duration: 0.36,
        delay: staggerDelay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className="bg-white border border-slate-900/[0.06] rounded-[24px] p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_12px_28px_-8px_rgba(15,23,42,0.12)] hover:border-slate-900/12"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onOpenDossier(machine.id)}
          className="cursor-pointer flex-1 min-w-[200px] text-left group focus:outline-none"
        >
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mb-1">
            <span className="font-mono text-sm font-extrabold text-[#0369A1] tabular-nums">
              {machine.code}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-slate-700">{machine.family}</span>
            {machine.zone && (
              <>
                <span aria-hidden="true">·</span>
                <span>{machine.zone}</span>
              </>
            )}
          </div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-[#0369A1] transition-colors">
            {machine.name}
          </h3>
        </button>

        <div className="text-right font-mono text-xs text-slate-500 tabular-nums">
          <div>
            <strong className="text-slate-900">{recordsCount}</strong> entrée(s)
          </div>
          {lastDate && <div className="text-[11px]">Dernière : {lastDate}</div>}
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenDossier(machine.id)}
            className="min-h-[44px] px-4 py-2 rounded-full bg-[#0369A1] hover:bg-[#0284C7] active:scale-[0.97] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Dossier ({recordsCount})</span>
          </button>

          <button
            type="button"
            onClick={() => onNewRecord(machine.id)}
            className="min-h-[44px] px-3.5 py-2 rounded-full bg-sky-50 hover:bg-sky-100 active:scale-[0.97] text-[#0369A1] text-xs font-bold inline-flex items-center gap-1 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nouvelle entrée</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onEdit(machine)}
            aria-label={`Modifier la machine ${machine.code}`}
            className="min-h-[44px] px-3.5 py-2 rounded-full bg-[#F2F4F7] hover:bg-slate-200/70 active:scale-[0.97] text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-all cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Modifier</span>
          </button>

          <button
            type="button"
            onClick={() => onDelete(machine)}
            aria-label={`Supprimer la machine ${machine.code}`}
            className="min-h-[44px] min-w-[44px] rounded-full bg-rose-50 hover:bg-rose-100 active:scale-[0.97] text-[#BE123C] inline-flex items-center justify-center transition-all cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </motion.div>
  );
};
