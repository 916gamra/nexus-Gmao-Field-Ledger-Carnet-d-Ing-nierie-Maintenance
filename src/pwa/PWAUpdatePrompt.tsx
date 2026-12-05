import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

/**
 * Listens for service worker waiting state (`registerType: 'prompt'`) so field technicians
 * never suffer unexpected page reloads while typing a maintenance report.
 */
export const PWAUpdatePrompt: React.FC = () => {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    let mounted = true;

    const inspectRegistration = (reg: ServiceWorkerRegistration) => {
      if (!mounted) return;
      if (reg.waiting) {
        setWaitingWorker(reg.waiting);
      }
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller && mounted) {
            setWaitingWorker(newWorker);
          }
        });
      });
    };

    navigator.serviceWorker.getRegistration().then((reg) => {
      if (reg) inspectRegistration(reg);
    }).catch(() => {
      // ignore SW lookup failure in restricted iframe environments
    });

    return () => {
      mounted = false;
    };
  }, []);

  if (!waitingWorker || dismissed) return null;

  const handleApplyUpdate = () => {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    setWaitingWorker(null);
    window.location.reload();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-18 right-4 z-50 max-w-sm rounded-2xl bg-[#0F172A] text-white p-3.5 shadow-xl border border-slate-700 flex items-center justify-between gap-3 no-print"
    >
      <div className="text-xs">
        <div className="font-bold">Mise à jour PWA disponible</div>
        <p className="text-slate-300 text-[11px] mt-0.5">
          Vos brouillons sont protégés. Appliquer maintenant ?
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleApplyUpdate}
          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Mettre à jour</span>
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Ignorer la mise à jour"
          className="min-h-[38px] min-w-[38px] rounded-xl text-slate-400 hover:text-white inline-flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
