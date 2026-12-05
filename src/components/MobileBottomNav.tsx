import React from 'react';
import { Archive, Database, FilePlus2, LayoutDashboard, Settings } from 'lucide-react';
import { ActiveTab } from './AppHeader';

interface MobileBottomNavProps {
  activeTab: ActiveTab;
  onSelectDashboard: () => void;
  onSelectJournal: () => void;
  onSelectEditor: () => void;
  onSelectMachines: () => void;
  onSelectBackup: () => void;
}

const ACTIVE_PILL_CLASSES =
  'oneui-nav-pill-active bg-[#E0F2FE]/95 text-[#0369A1] ring-1 ring-[#0284C7]/20 shadow-[0_4px_12px_-2px_rgba(3,105,161,0.18),inset_0_1px_0_rgba(255,255,255,0.95)]';
const INACTIVE_PILL_CLASSES =
  'oneui-nav-pill-inactive text-slate-600 hover:bg-slate-900/[0.03] hover:text-slate-900';

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectDashboard,
  onSelectJournal,
  onSelectEditor,
  onSelectMachines,
  onSelectBackup,
}) => {
  const items: Array<{
    id: ActiveTab;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  }> = [
    { id: 'dashboard', label: 'Accueil', Icon: LayoutDashboard, onClick: onSelectDashboard },
    { id: 'journal', label: 'Archives', Icon: Archive, onClick: onSelectJournal },
    { id: 'editor', label: 'Rédiger', Icon: FilePlus2, onClick: onSelectEditor },
    { id: 'machines', label: 'Machines', Icon: Settings, onClick: onSelectMachines },
    { id: 'backup', label: 'Données', Icon: Database, onClick: onSelectBackup },
  ];

  return (
    <nav
      aria-label="Navigation mobile"
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 px-2.5 sm:px-6 pb-[calc(env(safe-area-inset-bottom,0px)+10px)] pt-1 pointer-events-none no-print"
    >
      <div className="oneui-bottom-nav-capsule pointer-events-auto w-full h-[62px] p-1.5 grid grid-cols-5 gap-1 items-center rounded-full bg-white/72 backdrop-blur-2xl backdrop-saturate-180 border border-white/95 ring-1 ring-slate-900/[0.08] shadow-[0_18px_42px_-8px_rgba(15,23,42,0.22),0_6px_16px_-4px_rgba(15,23,42,0.10),inset_0_1px_1px_rgba(255,255,255,0.98)] will-change-transform">
        {items.map(({ id, label, Icon, onClick }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={onClick}
              aria-current={isActive ? 'page' : undefined}
              className={`h-full rounded-full flex flex-col items-center justify-center gap-0.5 transition-all active:scale-[0.96] cursor-pointer ${
                isActive ? ACTIVE_PILL_CLASSES : INACTIVE_PILL_CLASSES
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span
                className={`text-[10.5px] leading-none tracking-tight ${
                  isActive ? 'font-extrabold' : 'font-semibold'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
