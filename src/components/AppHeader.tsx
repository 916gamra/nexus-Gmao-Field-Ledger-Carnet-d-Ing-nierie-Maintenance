import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive,
  Boxes,
  CalendarClock,
  Cpu,
  Database,
  Download,
  FilePlus2,
  LayoutDashboard,
  Moon,
  Settings,
  Sun,
  WifiOff,
} from 'lucide-react';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { StorageBackendType } from '../storage/db';
import { ThemeMode } from '../hooks/useThemeMode';

export type ActiveTab =
  | 'dashboard'
  | 'journal'
  | 'editor'
  | 'machines'
  | 'components'
  | 'spares'
  | 'preventive'
  | 'backup';

interface AppHeaderProps {
  activeTab: ActiveTab;
  recordsCount: number;
  machinesCount: number;
  componentsCount: number;
  sparesCount: number;
  pmPlansCount: number;
  isOnline: boolean;
  storageBackend: StorageBackendType;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenNewEditor: () => void;
  onOpenMachines: () => void;
  onQuickExport: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  activeTab,
  recordsCount,
  machinesCount,
  componentsCount,
  sparesCount,
  pmPlansCount,
  isOnline,
  storageBackend,
  theme,
  onToggleTheme,
  onSelectTab,
  onOpenNewEditor,
  onOpenMachines,
  onQuickExport,
}) => {
  const catalogPills: Array<{
    id: ActiveTab;
    label: string;
    count?: number;
    Icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  }> = [
    {
      id: 'dashboard',
      label: 'Tableau de Bord',
      Icon: LayoutDashboard,
      onClick: () => onSelectTab('dashboard'),
    },
    {
      id: 'machines',
      label: 'Parc Machines',
      count: machinesCount,
      Icon: Settings,
      onClick: onOpenMachines,
    },
    {
      id: 'components',
      label: 'Catalogue Composants',
      count: componentsCount,
      Icon: Cpu,
      onClick: () => onSelectTab('components'),
    },
    {
      id: 'spares',
      label: 'Catalogue Pièces',
      count: sparesCount,
      Icon: Boxes,
      onClick: () => onSelectTab('spares'),
    },
    {
      id: 'preventive',
      label: 'Préventif & Gammes',
      count: pmPlansCount,
      Icon: CalendarClock,
      onClick: () => onSelectTab('preventive'),
    },
    {
      id: 'journal',
      label: 'Archives',
      count: recordsCount,
      Icon: Archive,
      onClick: () => onSelectTab('journal'),
    },
    {
      id: 'backup',
      label: 'Données & PWA',
      Icon: Database,
      onClick: () => onSelectTab('backup'),
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 pt-[calc(env(safe-area-inset-top,0px)+8px)] pb-2 px-3 sm:px-6 bg-[#F2F4F7]/92 pointer-events-none no-print space-y-2">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-auto h-12 sm:h-13 max-w-[1120px] mx-auto px-3.5 sm:px-5 rounded-[24px] bg-white/60 backdrop-blur-2xl backdrop-saturate-180 border border-white/95 ring-1 ring-slate-900/[0.08] shadow-[0_14px_34px_-6px_rgba(15,23,42,0.15),0_4px_12px_-2px_rgba(15,23,42,0.07),inset_0_1px_1px_rgba(255,255,255,0.98)] flex items-center justify-between gap-3 sm:gap-4 will-change-transform"
        >
          <a
            href="#dashboard"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('dashboard');
            }}
            className="flex items-center gap-2.5 text-base sm:text-lg font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            <img
              src="/pwa-192x192.png"
              alt=""
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-[9px] shadow-2xs shrink-0"
            />
            <span>GMAO Ledger</span>
          </a>

          <div className="hidden lg:flex items-center gap-1.5 text-xs font-mono font-bold text-slate-500">
            <span className="px-2.5 py-1 rounded-full bg-white/75 border border-slate-200/80 text-[#0369A1]">
              ISO 14224 · IEC 81346 · EN 13306 · eCl@ss
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <motion.button
              type="button"
              onClick={onToggleTheme}
              whileTap={{ scale: 0.92 }}
              whileHover={{ y: -1 }}
              aria-label={
                theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre'
              }
              title={
                theme === 'dark' ? 'Mode Clair (Light Mode)' : 'Mode Sombre (Dark Mode)'
              }
              className="min-h-[40px] min-w-[40px] rounded-full bg-white/80 border border-slate-900/10 text-slate-700 inline-flex items-center justify-center cursor-pointer overflow-hidden"
            >
              <AnimatePresence mode="wait" initial={false}>
                {theme === 'dark' ? (
                  <motion.span
                    key="sun"
                    initial={{ opacity: 0, rotate: -65, scale: 0.65 }}
                    animate={{ opacity: 1, rotate: 0, scale: 1 }}
                    exit={{ opacity: 0, rotate: 65, scale: 0.65 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="inline-flex items-center justify-center text-amber-400"
                  >
                    <Sun className="w-4 h-4" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="moon"
                    initial={{ opacity: 0, rotate: 65, scale: 0.65 }}
                    animate={{ opacity: 1, rotate: 0, scale: 1 }}
                    exit={{ opacity: 0, rotate: -65, scale: 0.65 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="inline-flex items-center justify-center text-[#0369A1]"
                  >
                    <Moon className="w-4 h-4" />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            <div className="md:hidden flex items-center gap-1.5">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={onQuickExport}
                aria-label="Exporter la sauvegarde JSON"
                title="Exporter JSON"
                className="min-h-[40px] min-w-[40px] rounded-full bg-white/80 border border-slate-900/10 text-slate-700 inline-flex items-center justify-center active:scale-[0.96] transition-transform cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#0369A1]" />
              </button>
            </div>

            <div className="hidden md:flex items-center gap-2">
              <PWAInstallButton />
              <motion.button
                type="button"
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.97 }}
                onClick={onOpenNewEditor}
                className="min-h-[40px] px-4 py-1.5 rounded-full bg-[#0369A1] hover:bg-[#0284C7] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Nouvelle Entrée</span>
              </motion.button>
            </div>
          </div>
        </motion.div>

        {/* Dedicated Pages & Engineering Catalogs Navigation Ribbon (Scrollable on Mobile, Full Bar on Desktop) */}
        <div className="pointer-events-auto max-w-[1120px] mx-auto">
          <nav
            aria-label="Catalogues et modules GMAO"
            className="flex items-center justify-start lg:justify-between gap-1 overflow-x-auto no-scrollbar py-1 px-1.5 rounded-[20px] bg-white/65 backdrop-blur-2xl border border-white/95 ring-1 ring-slate-900/[0.06] shadow-[0_8px_22px_-6px_rgba(15,23,42,0.10)]"
          >
            {catalogPills.map(({ id, label, count, Icon, onClick }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={onClick}
                  className={`min-h-[34px] px-2.5 py-1 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#0369A1] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white/90 hover:text-[#0369A1]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                  {typeof count === 'number' && (
                    <span
                      className={`font-mono text-[10.5px] px-1.5 py-0.2 rounded-full tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-200/80 text-slate-700'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {!isOnline && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-1.5 text-xs font-semibold text-[#B45309] flex items-center justify-center gap-2 no-print">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Mode Hors-Ligne Actif — Persistance locale {storageBackend}</span>
        </div>
      )}
    </>
  );
};
