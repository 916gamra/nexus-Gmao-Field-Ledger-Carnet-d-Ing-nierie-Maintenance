import React, { useEffect, useRef, useState } from 'react';
import { StorageBackendType } from '../storage/db';

interface SplashScreenProps {
  isDataReady: boolean;
  storageBackend: StorageBackendType;
  onComplete: () => void;
}

type SplashPhase = 'active' | 'exiting';

export const SplashScreen: React.FC<SplashScreenProps> = ({
  isDataReady,
  storageBackend,
  onComplete,
}) => {
  const [minDurationElapsed, setMinDurationElapsed] = useState(false);
  const [phase, setPhase] = useState<SplashPhase>('active');
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      onCompleteRef.current();
      return;
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const minWaitMs = reducedMotion ? 220 : 950;

    const minTimer = window.setTimeout(() => {
      setMinDurationElapsed(true);
    }, minWaitMs);

    // Safety guard: never allow splash to trap the user
    const maxTimer = window.setTimeout(() => {
      setPhase('exiting');
    }, 2400);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  useEffect(() => {
    if (isDataReady && minDurationElapsed && phase === 'active') {
      setPhase('exiting');
    }
  }, [isDataReady, minDurationElapsed, phase]);

  useEffect(() => {
    if (phase !== 'exiting') return;
    const exitTimer = window.setTimeout(() => {
      onCompleteRef.current();
    }, 340);
    return () => window.clearTimeout(exitTimer);
  }, [phase]);

  const isExiting = phase === 'exiting';

  return (
    <div
      role="status"
      aria-label="Initialisation de GMAO Field Ledger"
      aria-hidden={isExiting}
      className={`fixed inset-0 z-[100] min-h-dvh w-full bg-[#F2F4F7] pt-safe pb-safe flex flex-col items-center justify-between px-6 select-none no-print transition-all duration-300 ease-out ${
        isExiting ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Subtle Precision Technical Blueprint Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 42%, rgba(3, 105, 161, 0.08) 0%, rgba(242, 244, 247, 0) 62%), linear-gradient(to right, rgba(15, 23, 42, 0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(15, 23, 42, 0.025) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 28px 28px, 28px 28px',
        }}
      />

      {/* Top Spacer */}
      <div className="h-10 shrink-0" aria-hidden="true" />

      {/* Center Native Samsung One UI Brand Focal Composition */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-xs w-full">
        {/* Emblem Container with Precision Calibration Ring */}
        <div className="relative flex items-center justify-center mb-6 splash-emblem-in">
          <div
            aria-hidden="true"
            className="absolute -inset-3 rounded-[34px] border border-[#0369A1]/15 bg-white/50 shadow-[0_8px_30px_rgba(3,105,161,0.08)]"
          />
          <div
            aria-hidden="true"
            className="absolute -inset-5 rounded-[38px] border border-dashed border-[#0369A1]/20 splash-ring-spin"
          />
          <img
            src="/pwa-192x192.png"
            alt="Icône GMAO Field Ledger"
            width={92}
            height={92}
            className="relative w-[92px] h-[92px] rounded-[26px] shadow-[0_12px_28px_rgba(3,105,161,0.22)]"
          />
        </div>

        {/* App Name & Technical Subtitle */}
        <div className="space-y-1.5 splash-text-in">
          <h2 className="text-[24px] sm:text-[26px] font-extrabold tracking-tight text-[#0F172A]">
            GMAO Field Ledger
          </h2>
          <p className="font-mono text-[11px] font-bold tracking-[0.16em] uppercase text-[#0369A1]">
            Ingénierie &amp; Maintenance
          </p>
        </div>

        {/* Precision Calibration Progress Track */}
        <div className="w-44 mt-7 space-y-2.5 splash-text-in">
          <div className="h-1 w-full rounded-full bg-slate-200/90 overflow-hidden">
            <div
              className={`h-full rounded-full bg-gradient-to-r from-[#0369A1] to-[#0284C7] transition-all duration-700 ease-out ${
                isDataReady ? 'w-full' : 'w-2/3'
              }`}
            />
          </div>
          <p className="font-mono text-[11px] text-slate-500 tabular-nums">
            {isDataReady ? `Base ${storageBackend} prête` : 'Chargement carnet local...'}
          </p>
        </div>
      </div>

      {/* Bottom One UI 8 Signature Footer */}
      <footer className="relative z-10 pb-6 pt-4 flex flex-col items-center gap-1.5 text-center splash-text-in">
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-slate-400">
          <span>Offline-First</span>
          <span aria-hidden="true">·</span>
          <span>RCA</span>
          <span aria-hidden="true">·</span>
          <span>Rapport A4</span>
        </div>
      </footer>
    </div>
  );
};
