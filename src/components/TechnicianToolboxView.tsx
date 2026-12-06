import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  Calculator,
  Check,
  Cog,
  Droplets,
  Edit3,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  Machine,
  TechKnowledgeNote,
  TechNoteCategory,
  TechnicianProfile,
} from '../domain/types';
import {
  convertIndustrialUnit,
  solveHydraulics,
  solveOhmLaw,
  solveThreePhaseMotor,
  solveTransmission,
} from '../domain/engineeringCalculators';
import {
  filterTechKnowledgeNotes,
  formatTechnicianSignature,
} from '../domain/profileAndZonesLogic';
import { buildPeerSyncPacket } from '../domain/peerSyncProtocol';
import { shareFilesOrTextNative } from '../platform/nativeBridge';
import { OneUISelect, SelectOption } from './OneUISelect';

interface TechnicianToolboxViewProps {
  techNotes: TechKnowledgeNote[];
  machines: Machine[];
  profile: TechnicianProfile;
  onSaveTechNote: (note: TechKnowledgeNote) => Promise<boolean>;
  onDeleteTechNote: (noteId: string) => Promise<void>;
  onNotify?: (msg: string) => void;
}

type ToolboxSubTab = 'calculators' | 'knowledge';
type ActiveCalculatorId = 'ohm' | 'motor3ph' | 'hydraulics' | 'transmission' | 'units';
type UnitKind =
  | 'BAR_TO_PSI'
  | 'PSI_TO_BAR'
  | 'BAR_TO_MPA'
  | 'KW_TO_HP'
  | 'HP_TO_KW'
  | 'NM_TO_KGFM'
  | 'C_TO_F';

const CATEGORY_META: Record<
  TechNoteCategory,
  { label: string; short: string; textClass: string; iconBgClass: string }
> = {
  ELECTRIQUE: {
    label: 'Électrique',
    short: 'Élec',
    textClass: 'text-[#B45309]',
    iconBgClass: 'bg-amber-50 text-[#B45309]',
  },
  MECANIQUE: {
    label: 'Mécanique',
    short: 'Méca',
    textClass: 'text-[#0369A1]',
    iconBgClass: 'bg-[#E0F2FE] text-[#0369A1]',
  },
  HYDRAULIQUE: {
    label: 'Hydraulique',
    short: 'Hydro',
    textClass: 'text-[#0E7490]',
    iconBgClass: 'bg-cyan-50 text-[#0E7490]',
  },
  AUTOMATISME: {
    label: 'Automatisme / VFD',
    short: 'Auto',
    textClass: 'text-[#4338CA]',
    iconBgClass: 'bg-indigo-50 text-[#4338CA]',
  },
  SECURITE_LOTO: {
    label: 'Sécurité / LOTO',
    short: 'LOTO',
    textClass: 'text-[#BE123C]',
    iconBgClass: 'bg-rose-50 text-[#BE123C]',
  },
  METHODE: {
    label: 'Méthode & Diagnostic',
    short: 'Méthode',
    textClass: 'text-[#047857]',
    iconBgClass: 'bg-emerald-50 text-[#047857]',
  },
};

export const TechnicianToolboxView: React.FC<TechnicianToolboxViewProps> = ({
  techNotes,
  profile,
  onSaveTechNote,
  onDeleteTechNote,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<ToolboxSubTab>('calculators');
  const [activeCalc, setActiveCalc] = useState<ActiveCalculatorId>('ohm');

  // -------------------------------------------------------------------------
  // 1. Ohm's Law State (enter any 2)
  // -------------------------------------------------------------------------
  const [ohmU, setOhmU] = useState<string>('400');
  const [ohmI, setOhmI] = useState<string>('');
  const [ohmR, setOhmR] = useState<string>('32');
  const [ohmP, setOhmP] = useState<string>('');

  const ohmResult = useMemo(() => {
    const parseNum = (v: string) => {
      const trimmed = v.trim();
      if (!trimmed) return null;
      const n = Number(trimmed);
      return Number.isFinite(n) && n > 0 ? n : null;
    };
    return solveOhmLaw({
      voltageV: parseNum(ohmU),
      currentA: parseNum(ohmI),
      resistanceOhm: parseNum(ohmR),
      powerW: parseNum(ohmP),
    });
  }, [ohmU, ohmI, ohmR, ohmP]);

  // -------------------------------------------------------------------------
  // 2. 3-Phase Motor Calculator State
  // -------------------------------------------------------------------------
  const [motorMode, setMotorMode] = useState<'KW_TO_A' | 'A_TO_KW'>('KW_TO_A');
  const [motorVoltage, setMotorVoltage] = useState<string>('400');
  const [motorPowerKw, setMotorPowerKw] = useState<string>('11');
  const [motorCurrentA, setMotorCurrentA] = useState<string>('21.5');
  const [motorCosPhi, setMotorCosPhi] = useState<string>('0.85');
  const [motorEffPercent, setMotorEffPercent] = useState<string>('90');

  const motorResult = useMemo(() => {
    return solveThreePhaseMotor({
      mode: motorMode,
      voltageV: Number(motorVoltage) || 400,
      powerKw: Number(motorPowerKw) || 0,
      currentA: Number(motorCurrentA) || 0,
      powerFactorCosPhi: Number(motorCosPhi) || 0.85,
      efficiencyPercent: Number(motorEffPercent) || 90,
    });
  }, [motorMode, motorVoltage, motorPowerKw, motorCurrentA, motorCosPhi, motorEffPercent]);

  // -------------------------------------------------------------------------
  // 3. Hydraulics Calculator State
  // -------------------------------------------------------------------------
  const [hydPressureBar, setHydPressureBar] = useState<string>('180');
  const [hydBoreMm, setHydBoreMm] = useState<string>('100');
  const [hydRodMm, setHydRodMm] = useState<string>('56');
  const [hydFlowLpm, setHydFlowLpm] = useState<string>('45');

  const hydResult = useMemo(() => {
    return solveHydraulics({
      pressureBar: Number(hydPressureBar) || 0,
      boreDiameterMm: Number(hydBoreMm) || 0,
      rodDiameterMm: Number(hydRodMm) || 0,
      flowRateLpm: Number(hydFlowLpm) || 0,
    });
  }, [hydPressureBar, hydBoreMm, hydRodMm, hydFlowLpm]);

  // -------------------------------------------------------------------------
  // 4. Transmission & Torque Calculator State
  // -------------------------------------------------------------------------
  const [trDriverRpm, setTrDriverRpm] = useState<string>('1450');
  const [trDriverDiaMm, setTrDriverDiaMm] = useState<string>('125');
  const [trDrivenDiaMm, setTrDrivenDiaMm] = useState<string>('315');
  const [trPowerKw, setTrPowerKw] = useState<string>('7.5');

  const trResult = useMemo(() => {
    return solveTransmission({
      driverRpm: Number(trDriverRpm) || 0,
      driverDiameterMm: Number(trDriverDiaMm) || 0,
      drivenDiameterMm: Number(trDrivenDiaMm) || 0,
      transmittedPowerKw: Number(trPowerKw) || 0,
    });
  }, [trDriverRpm, trDriverDiaMm, trDrivenDiaMm, trPowerKw]);

  // -------------------------------------------------------------------------
  // 5. Industrial Unit Converter State
  // -------------------------------------------------------------------------
  const [unitValue, setUnitValue] = useState<string>('160');
  const [unitKind, setUnitKind] = useState<UnitKind>('BAR_TO_PSI');

  const unitKindOptions = useMemo<SelectOption<UnitKind>[]>(
    () => [
      { value: 'BAR_TO_PSI', badge: 'bar→PSI', label: 'Pression : bar → PSI (lb/in²)' },
      { value: 'PSI_TO_BAR', badge: 'PSI→bar', label: 'Pression : PSI → bar' },
      { value: 'BAR_TO_MPA', badge: 'bar→MPa', label: 'Pression : bar → MPa' },
      { value: 'KW_TO_HP', badge: 'kW→CV', label: 'Puissance : kW → CV / HP' },
      { value: 'HP_TO_KW', badge: 'CV→kW', label: 'Puissance : CV / HP → kW' },
      { value: 'NM_TO_KGFM', badge: 'N·m', label: 'Couple : N·m → kgf·m' },
      { value: 'C_TO_F', badge: '°C→°F', label: 'Température : °C → °F' },
    ],
    []
  );

  const unitResult = useMemo(
    () => convertIndustrialUnit(Number(unitValue) || 0, unitKind),
    [unitValue, unitKind]
  );

  // -------------------------------------------------------------------------
  // Part 2: Carnet de Savoir-Faire (Knowledge Base) State
  // -------------------------------------------------------------------------
  const [noteQuery, setNoteQuery] = useState('');
  const [noteCategoryFilter, setNoteCategoryFilter] = useState<TechNoteCategory | 'ALL'>('ALL');
  const [editingNote, setEditingNote] = useState<TechKnowledgeNote | null>(null);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);

  // Form fields for Note Bottom-Sheet
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState<TechNoteCategory>('ELECTRIQUE');
  const [draftTaskContext, setDraftTaskContext] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftSafetyWarning, setDraftSafetyWarning] = useState('');
  const [draftTagsText, setDraftTagsText] = useState('');
  const [draftPinned, setDraftPinned] = useState(true);

  const noteCategoryOptions = useMemo<SelectOption<TechNoteCategory>[]>(
    () =>
      (Object.keys(CATEGORY_META) as TechNoteCategory[]).map((cat) => ({
        value: cat,
        badge: CATEGORY_META[cat].short,
        label: CATEGORY_META[cat].label,
      })),
    []
  );

  useEffect(() => {
    if (!isNoteModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsNoteModalOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isNoteModalOpen]);

  const filteredNotes = useMemo(
    () => filterTechKnowledgeNotes(techNotes, noteCategoryFilter, noteQuery),
    [techNotes, noteQuery, noteCategoryFilter]
  );

  const openCreateNoteModal = () => {
    setEditingNote(null);
    setDraftTitle('');
    setDraftCategory('ELECTRIQUE');
    setDraftTaskContext('');
    setDraftContent('');
    setDraftSafetyWarning('');
    setDraftTagsText('');
    setDraftPinned(true);
    setIsNoteModalOpen(true);
  };

  const openEditNoteModal = (note: TechKnowledgeNote) => {
    setEditingNote(note);
    setDraftTitle(note.title);
    setDraftCategory(note.category);
    setDraftTaskContext(note.taskContext || note.summary || '');
    setDraftContent(note.content);
    setDraftSafetyWarning(note.safetyWarning || '');
    setDraftTagsText(note.tags.join(', '));
    setDraftPinned(Boolean(note.pinned));
    setIsNoteModalOpen(true);
  };

  const handleSaveNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim() || !draftContent.trim()) return;
    const nowIso = new Date().toISOString();
    const tags = draftTagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const saved: TechKnowledgeNote = {
      id: editingNote?.id || `tn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: draftTitle.trim(),
      category: draftCategory,
      taskContext: draftTaskContext.trim() || 'Intervention générale terrain',
      content: draftContent.trim(),
      safetyWarning: draftSafetyWarning.trim() || undefined,
      tags,
      authorName: formatTechnicianSignature(profile),
      pinned: draftPinned,
      createdAt: editingNote?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    await onSaveTechNote(saved);
    setIsNoteModalOpen(false);
    onNotify?.(
      editingNote
        ? `Leçon « ${saved.title} » mise à jour.`
        : `Leçon « ${saved.title} » ajoutée au Carnet de Savoir-Faire.`
    );
  };

  const handleTogglePin = async (note: TechKnowledgeNote) => {
    await onSaveTechNote({
      ...note,
      pinned: !note.pinned,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleShareNoteWithColleague = async (note: TechKnowledgeNote) => {
    const packet = buildPeerSyncPacket({
      profile,
      kind: 'TECH_NOTE_SHARE',
      message: `Partage fiche savoir-faire : ${note.title}`,
      techNotes: [note],
    });
    const jsonText = JSON.stringify(packet, null, 2);
    const packetFile = new File(
      [jsonText],
      `savoir_${note.id.replace(/[^a-zA-Z0-9_-]/g, '_')}.gmao.peer.json`,
      { type: 'application/json' }
    );

    const readableSummary = [
      `[CARNET SAVOIR-FAIRE GMAO] ${note.title}`,
      `Domaine : ${CATEGORY_META[note.category].label} | Tâche : ${note.taskContext || note.summary || 'Terrain'}`,
      note.safetyWarning ? `SÉCURITÉ LOTO : ${note.safetyWarning}` : '',
      '',
      note.content,
      '',
      `— ${formatTechnicianSignature(profile)}`,
    ]
      .filter(Boolean)
      .join('\n');

    const res = await shareFilesOrTextNative({
      title: `Savoir-Faire : ${note.title}`,
      text: readableSummary,
      files: [packetFile],
    });

    if (res.method === 'clipboard' || res.method === 'CLIPBOARD_FALLBACK') {
      onNotify?.('Fiche copiée dans le presse-papiers.');
    } else if (res.method === 'download' || res.method === 'DOWNLOAD_FALLBACK') {
      onNotify?.('Paquet savoir-faire téléchargé pour partage.');
    } else {
      onNotify?.('Fiche savoir-faire partagée au collègue.');
    }
  };

  const handleShareCalcSummary = async (title: string, summaryLines: string[]) => {
    const text = [`[CALCULATEUR GMAO — ${title}]`, ...summaryLines].join('\n');
    const res = await shareFilesOrTextNative({ title, text });
    if (res.method === 'clipboard' || res.method === 'CLIPBOARD_FALLBACK') {
      onNotify?.('Résultat du calcul copié dans le presse-papiers.');
    } else {
      onNotify?.('Résultat du calcul partagé.');
    }
  };

  return (
    <div className="space-y-3 pb-4">
      {/* =====================================================================
       * STICKY SAMSUNG ONE UI 8 CAPSULE SWITCHER & FILTERS
       * ===================================================================== */}
      <div className="sticky top-[62px] z-20 rounded-[24px] p-2 bg-white/88 backdrop-blur-2xl backdrop-saturate-180 border border-white/95 ring-1 ring-slate-900/[0.08] shadow-[0_12px_26px_-10px_rgba(15,23,42,0.14)] space-y-2">
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-full bg-[#F2F4F7]">
          <button
            type="button"
            onClick={() => setSubTab('calculators')}
            className={`min-h-[38px] px-2.5 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'calculators'
                ? 'bg-[#0369A1] text-white shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <Calculator className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Calculatrices (5)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('knowledge')}
            className={`min-h-[38px] px-2.5 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'knowledge'
                ? 'bg-[#047857] text-white shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Savoir-Faire ({techNotes.length})</span>
          </button>
        </div>

        {subTab === 'calculators' ? (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'ohm', label: 'Loi d’Ohm', Icon: Zap },
                { id: 'motor3ph', label: 'Moteur 3~', Icon: Sparkles },
                { id: 'hydraulics', label: 'Hydraulique', Icon: Droplets },
                { id: 'transmission', label: 'Poulies & C', Icon: Cog },
                { id: 'units', label: 'Unités SI', Icon: Wrench },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = activeCalc === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveCalc(id)}
                  className={`min-h-[32px] px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-[#F8FAFC] border border-slate-200 text-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={noteQuery}
                  onChange={(e) => setNoteQuery(e.target.value)}
                  placeholder="Rechercher procédure, LOTO, réglage..."
                  className="w-full min-h-[40px] rounded-full border border-slate-200 bg-white pl-9 pr-8 text-xs text-slate-900"
                />
                {noteQuery && (
                  <button
                    type="button"
                    onClick={() => setNoteQuery('')}
                    aria-label="Effacer la recherche"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={openCreateNoteModal}
                className="min-h-[40px] px-3.5 rounded-full bg-[#047857] text-white text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer active:scale-[0.98]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Leçon</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setNoteCategoryFilter('ALL')}
                className={`min-h-[30px] px-3 rounded-full text-[10.5px] font-bold shrink-0 cursor-pointer whitespace-nowrap ${
                  noteCategoryFilter === 'ALL'
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-[#F8FAFC] border border-slate-200 text-slate-700'
                }`}
              >
                Toutes ({techNotes.length})
              </button>
              {(Object.keys(CATEGORY_META) as TechNoteCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNoteCategoryFilter(cat)}
                  className={`min-h-[30px] px-3 rounded-full text-[10.5px] font-bold shrink-0 cursor-pointer whitespace-nowrap ${
                    noteCategoryFilter === cat
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-[#F8FAFC] border border-slate-200 text-slate-700'
                  }`}
                >
                  {CATEGORY_META[cat].short}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
       * PART 1: ENGINEERING CALCULATOR CARDS
       * ===================================================================== */}
      {subTab === 'calculators' ? (
        <motion.div
          key={activeCalc}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="space-y-3"
        >
          {/* 1. OHM'S LAW & POWER SOLVER */}
          {activeCalc === 'ohm' && (
            <div className="bg-white/95 border border-sky-900/[0.08] rounded-[26px] p-4 shadow-[0_8px_24px_-10px_rgba(3,105,161,0.12),0_1px_2px_rgba(15,23,42,0.04)] space-y-3.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-amber-50 text-[#B45309] flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Électrotechnique · Saisir 2 grandeurs
                    </p>
                    <h3 className="text-[15px] font-extrabold text-slate-900 leading-snug">
                      Loi d’Ohm & Puissance (P, U, I, R)
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOhmU('');
                    setOhmI('');
                    setOhmR('');
                    setOhmP('');
                  }}
                  className="min-h-[36px] px-3 rounded-full bg-[#F2F4F7] text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer hover:bg-slate-200/70"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Vider</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Tension U (V)
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={ohmU}
                    onChange={(e) => setOhmU(e.target.value)}
                    placeholder="400"
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Courant I (A)
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={ohmI}
                    onChange={(e) => setOhmI(e.target.value)}
                    placeholder="12.5"
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Résistance R (Ω)
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={ohmR}
                    onChange={(e) => setOhmR(e.target.value)}
                    placeholder="32"
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Puissance P (W)
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={ohmP}
                    onChange={(e) => setOhmP(e.target.value)}
                    placeholder="5000"
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
              </div>

              {ohmResult.ok ? (
                <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-mono font-bold text-[#0369A1]">
                      {ohmResult.formulasUsed.join(' · ')}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleShareCalcSummary('Loi d’Ohm (P, U, I, R)', [
                          `U = ${ohmResult.voltageV} V`,
                          `I = ${ohmResult.currentA} A`,
                          `R = ${ohmResult.resistanceOhm} Ω`,
                          `P = ${ohmResult.powerW} W (${ohmResult.powerKw} kW)`,
                          `Formules : ${ohmResult.formulasUsed.join(' | ')}`,
                        ])
                      }
                      className="min-h-[34px] px-3 rounded-full bg-[#E0F2FE] text-[#0369A1] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Partager</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Tension (U)
                      </div>
                      <div className="text-base font-mono font-extrabold text-[#B45309] tabular-nums mt-0.5">
                        {ohmResult.voltageV} V
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Intensité (I)
                      </div>
                      <div className="text-base font-mono font-extrabold text-[#0369A1] tabular-nums mt-0.5">
                        {ohmResult.currentA} A
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Résistance (R)
                      </div>
                      <div className="text-base font-mono font-extrabold text-[#047857] tabular-nums mt-0.5">
                        {ohmResult.resistanceOhm} Ω
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Puissance (P)
                      </div>
                      <div className="text-sm font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
                        {ohmResult.powerW} W ({ohmResult.powerKw} kW)
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200 text-xs text-[#B45309] font-semibold">
                  Saisissez au moins 2 valeurs strictement positives (U, I, R ou P) pour afficher le résultat.
                </div>
              )}
            </div>
          )}

          {/* 2. 3-PHASE MOTOR CALCULATOR */}
          {activeCalc === 'motor3ph' && (
            <div className="bg-white/95 border border-sky-900/[0.08] rounded-[26px] p-4 shadow-[0_8px_24px_-10px_rgba(3,105,161,0.12),0_1px_2px_rgba(15,23,42,0.04)] space-y-3.5">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#E0F2FE] text-[#0369A1] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    IEC 60034 · NF C 15-100 Triphasé
                  </p>
                  <h3 className="text-[15px] font-extrabold text-slate-900 leading-snug">
                    Moteur 3~ · In, Relais Ir & Câble Cu
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-full bg-[#F2F4F7]">
                <button
                  type="button"
                  onClick={() => setMotorMode('KW_TO_A')}
                  className={`min-h-[36px] px-2 rounded-full text-[11px] font-extrabold cursor-pointer ${
                    motorMode === 'KW_TO_A'
                      ? 'bg-[#0369A1] text-white shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  kW → Ampères (In)
                </button>
                <button
                  type="button"
                  onClick={() => setMotorMode('A_TO_KW')}
                  className={`min-h-[36px] px-2 rounded-full text-[11px] font-extrabold cursor-pointer ${
                    motorMode === 'A_TO_KW'
                      ? 'bg-[#0369A1] text-white shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Ampères → kW
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Tension Réseau U (V)
                  </span>
                  <input
                    type="number"
                    value={motorVoltage}
                    onChange={(e) => setMotorVoltage(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>

                {motorMode === 'KW_TO_A' ? (
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Puissance Arbre P (kW)
                    </span>
                    <input
                      type="number"
                      step="any"
                      value={motorPowerKw}
                      onChange={(e) => setMotorPowerKw(e.target.value)}
                      className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                    />
                  </label>
                ) : (
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Courant Mesuré I (A)
                    </span>
                    <input
                      type="number"
                      step="any"
                      value={motorCurrentA}
                      onChange={(e) => setMotorCurrentA(e.target.value)}
                      className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                    />
                  </label>
                )}

                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Facteur cos φ
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={motorCosPhi}
                    onChange={(e) => setMotorCosPhi(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Rendement η (%)
                  </span>
                  <input
                    type="number"
                    step="1"
                    value={motorEffPercent}
                    onChange={(e) => setMotorEffPercent(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
              </div>

              {motorResult.ok && (
                <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-mono font-bold text-[#0369A1]">
                      Réseau {motorVoltage}V · {motorResult.apparentPowerKva} kVA
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleShareCalcSummary(`Moteur 3~ ${motorResult.shaftPowerKw} kW`, [
                          `Courant nominal In = ${motorResult.lineCurrentA} A`,
                          `Puissance arbre = ${motorResult.shaftPowerKw} kW`,
                          `Puissance apparente = ${motorResult.apparentPowerKva} kVA`,
                          `Réglage relais thermique = ${motorResult.thermalRelayMinA} A à ${motorResult.thermalRelayMaxA} A`,
                          `Section câble Cu conseillée = ${motorResult.recommendedCableMm2}`,
                        ])
                      }
                      className="min-h-[34px] px-3 rounded-full bg-[#E0F2FE] text-[#0369A1] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Partager</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Courant Ligne In
                      </div>
                      <div className="text-base font-mono font-extrabold text-[#0369A1] tabular-nums mt-0.5">
                        {motorResult.lineCurrentA} A
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Puissance Utile
                      </div>
                      <div className="text-base font-mono font-extrabold text-[#B45309] tabular-nums mt-0.5">
                        {motorResult.shaftPowerKw} kW
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Relais Thermique Ir
                      </div>
                      <div className="text-xs font-mono font-extrabold text-[#047857] tabular-nums mt-0.5">
                        {motorResult.thermalRelayMinA} – {motorResult.thermalRelayMaxA} A
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Câble Conseillé
                      </div>
                      <div className="text-xs font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
                        {motorResult.recommendedCableMm2}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. HYDRAULICS CALCULATOR */}
          {activeCalc === 'hydraulics' && (
            <div className="bg-white/95 border border-sky-900/[0.08] rounded-[26px] p-4 shadow-[0_8px_24px_-10px_rgba(3,105,161,0.12),0_1px_2px_rgba(15,23,42,0.04)] space-y-3.5">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-cyan-50 text-[#0E7490] flex items-center justify-center shrink-0">
                  <Droplets className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Oléohydraulique · F = P×S · P = P×Q/600
                  </p>
                  <h3 className="text-[15px] font-extrabold text-slate-900 leading-snug">
                    Vérin (Poussée / Tirée) & Débit
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Pression Service (bar)
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={hydPressureBar}
                    onChange={(e) => setHydPressureBar(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Ø Alésage D (mm)
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={hydBoreMm}
                    onChange={(e) => setHydBoreMm(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Ø Tige Vérin d (mm)
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={hydRodMm}
                    onChange={(e) => setHydRodMm(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Débit Pompe Q (L/min)
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={hydFlowLpm}
                    onChange={(e) => setHydFlowLpm(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
              </div>

              {hydResult.ok ? (
                <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-mono font-bold text-[#0E7490]">
                      Vérin Ø{hydBoreMm}/{hydRodMm} mm @ {hydPressureBar} bar
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleShareCalcSummary(
                          `Vérin Hydraulique Ø${hydBoreMm}/${hydRodMm} @ ${hydPressureBar} bar`,
                          [
                            `Force poussée = ${hydResult.pushForceKn} kN (${hydResult.pushForceTonnes} t)`,
                            `Force tirée = ${hydResult.pullForceKn} kN (${hydResult.pullForceTonnes} t)`,
                            `Vitesse sortie = ${hydResult.extendSpeedMmPerSec} mm/s | Rentrée = ${hydResult.retractSpeedMmPerSec} mm/s`,
                            `Puissance hydraulique = ${hydResult.hydraulicPowerKw} kW`,
                          ]
                        )
                      }
                      className="min-h-[34px] px-3 rounded-full bg-cyan-50 text-[#0E7490] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Partager</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Force Poussée
                      </div>
                      <div className="text-sm font-mono font-extrabold text-[#B45309] tabular-nums mt-0.5">
                        {hydResult.pushForceKn} kN ({hydResult.pushForceTonnes} t)
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Force Tirée
                      </div>
                      <div className="text-sm font-mono font-extrabold text-[#0369A1] tabular-nums mt-0.5">
                        {hydResult.pullForceKn} kN ({hydResult.pullForceTonnes} t)
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Vitesse (Sortie/Ret.)
                      </div>
                      <div className="text-xs font-mono font-extrabold text-[#047857] tabular-nums mt-0.5">
                        {hydResult.extendSpeedMmPerSec} / {hydResult.retractSpeedMmPerSec} mm/s
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Puissance Hyd.
                      </div>
                      <div className="text-sm font-mono font-extrabold text-[#BE123C] tabular-nums mt-0.5">
                        {hydResult.hydraulicPowerKw} kW
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-rose-50/80 border border-rose-200 text-xs text-[#BE123C] font-semibold">
                  {hydResult.error}
                </div>
              )}
            </div>
          )}

          {/* 4. TRANSMISSION & TORQUE CALCULATOR */}
          {activeCalc === 'transmission' && (
            <div className="bg-white/95 border border-sky-900/[0.08] rounded-[26px] p-4 shadow-[0_8px_24px_-10px_rgba(3,105,161,0.12),0_1px_2px_rgba(15,23,42,0.04)] space-y-3.5">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-indigo-50 text-[#4338CA] flex items-center justify-center shrink-0">
                  <Cog className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Cinématique · Poulies, Courroies, Pignons
                  </p>
                  <h3 className="text-[15px] font-extrabold text-slate-900 leading-snug">
                    Rapport Réduction, Vitesse N2 & Couple
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Vitesse N1 (tr/min)
                  </span>
                  <input
                    type="number"
                    value={trDriverRpm}
                    onChange={(e) => setTrDriverRpm(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Ø Menant D1 (mm)
                  </span>
                  <input
                    type="number"
                    value={trDriverDiaMm}
                    onChange={(e) => setTrDriverDiaMm(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Ø Mené D2 (mm)
                  </span>
                  <input
                    type="number"
                    value={trDrivenDiaMm}
                    onChange={(e) => setTrDrivenDiaMm(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Puissance P (kW)
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={trPowerKw}
                    onChange={(e) => setTrPowerKw(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
              </div>

              {trResult.ok && (
                <div className="pt-3 border-t border-slate-200/80 grid grid-cols-2 gap-2">
                  <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Vitesse Sortie N2
                    </div>
                    <div className="text-sm font-mono font-extrabold text-[#B45309] tabular-nums mt-0.5">
                      {trResult.drivenRpm} tr/min (i={trResult.ratio})
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Vitesse Courroie
                    </div>
                    <div className="text-sm font-mono font-extrabold text-[#0369A1] tabular-nums mt-0.5">
                      {trResult.beltLinearSpeedMps} m/s
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Couple Moteur C1
                    </div>
                    <div className="text-sm font-mono font-extrabold text-[#047857] tabular-nums mt-0.5">
                      {trResult.driverTorqueNm} N·m
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Couple Sortie C2
                    </div>
                    <div className="text-sm font-mono font-extrabold text-[#BE123C] tabular-nums mt-0.5">
                      {trResult.drivenTorqueNm} N·m
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. INDUSTRIAL UNIT CONVERTER */}
          {activeCalc === 'units' && (
            <div className="bg-white/95 border border-sky-900/[0.08] rounded-[26px] p-4 shadow-[0_8px_24px_-10px_rgba(3,105,161,0.12),0_1px_2px_rgba(15,23,42,0.04)] space-y-3.5">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-emerald-50 text-[#047857] flex items-center justify-center shrink-0">
                  <Wrench className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Conversion Rapide SI / Impérial
                  </p>
                  <h3 className="text-[15px] font-extrabold text-slate-900 leading-snug">
                    Pression, Puissance, Couple & Température
                  </h3>
                </div>
              </div>

              <div className="space-y-2.5">
                <div>
                  <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Type de conversion
                  </span>
                  <OneUISelect
                    value={unitKind}
                    options={unitKindOptions}
                    onChange={setUnitKind}
                    ariaLabel="Type de conversion"
                    sheetTitle="Choisir la conversion"
                    variant="field"
                  />
                </div>

                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Valeur à convertir
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={unitValue}
                    onChange={(e) => setUnitValue(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] font-mono text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono font-semibold text-slate-500">
                    {unitResult.formula}
                  </div>
                  <div className="text-lg font-mono font-extrabold text-[#0369A1] tabular-nums mt-0.5">
                    {unitResult.outputValue} {unitResult.outputUnit}
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-slate-600 tabular-nums shrink-0">
                  {unitValue || 0} → {unitResult.outputValue} {unitResult.outputUnit}
                </span>
              </div>
            </div>
          )}
        </motion.div>
      ) : (
        /* =====================================================================
         * PART 2: CARNET DE SAVOIR-FAIRE (TASK-CENTRIC FIELD LESSONS)
         * ===================================================================== */
        <div className="space-y-2.5">
          {filteredNotes.length === 0 ? (
            <div className="bg-white/95 border border-slate-900/[0.06] rounded-[24px] p-7 text-center space-y-3">
              <BookOpen className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-xs font-bold text-slate-700">
                Aucune fiche de savoir-faire ne correspond à ce filtre.
              </p>
              <button
                type="button"
                onClick={openCreateNoteModal}
                className="min-h-[42px] px-5 rounded-full bg-[#047857] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Créer une leçon</span>
              </button>
            </div>
          ) : (
            filteredNotes.map((note) => {
              const meta = CATEGORY_META[note.category];
              return (
                <article
                  key={note.id}
                  className="bg-white/95 border border-sky-900/[0.08] rounded-[24px] p-4 shadow-[0_8px_24px_-10px_rgba(3,105,161,0.10),0_1px_2px_rgba(15,23,42,0.04)] space-y-2.5"
                >
                  {/* Unboxed quiet metadata header + pin action */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                        <span className={`font-extrabold uppercase tracking-wider ${meta.textClass}`}>
                          {meta.label}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span className="font-semibold text-slate-500 truncate">
                          {note.taskContext || note.summary || 'Procédure terrain'}
                        </span>
                      </div>
                      <h4 className="text-[14.5px] font-extrabold text-slate-900 leading-snug">
                        {note.title}
                      </h4>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleTogglePin(note)}
                      aria-label={note.pinned ? 'Désépingler la leçon' : 'Épingler en tête'}
                      className={`min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        note.pinned
                          ? 'bg-amber-50 text-[#B45309] border border-amber-200'
                          : 'bg-[#F2F4F7] text-slate-400'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {note.safetyWarning && (
                    <div className="p-2.5 rounded-2xl bg-rose-50/80 border border-rose-200 flex items-start gap-2 text-[#BE123C] text-[11px] font-bold">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{note.safetyWarning}</span>
                    </div>
                  )}

                  <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                    {note.content}
                  </div>

                  {note.tags.length > 0 && (
                    <div className="text-[10.5px] font-mono text-slate-500 truncate">
                      {note.tags.map((tag) => `#${tag}`).join(' · ')}
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-900/[0.06] flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold text-slate-500 truncate">
                      {note.authorName || note.author || formatTechnicianSignature(profile)}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleShareNoteWithColleague(note)}
                        className="min-h-[34px] px-3 rounded-full bg-[#E0F2FE] text-[#0369A1] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Partager</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditNoteModal(note)}
                        aria-label={`Modifier ${note.title}`}
                        className="min-h-[34px] min-w-[34px] rounded-full bg-[#F2F4F7] text-slate-700 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTechNote(note.id)}
                        aria-label={`Supprimer ${note.title}`}
                        className="min-h-[34px] min-w-[34px] rounded-full bg-rose-50 text-[#BE123C] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* =====================================================================
       * SAMSUNG ONE UI 8 BOTTOM SHEET FOR CREATING / EDITING KNOWLEDGE NOTES
       * ===================================================================== */}
      {isNoteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tech-note-sheet-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsNoteModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSaveNoteSubmit}
            className="oneui-sheet-up w-full max-w-[430px] max-h-[88dvh] bg-white rounded-t-[28px] border-t border-slate-200/80 shadow-[0_-20px_50px_-15px_rgba(15,23,42,0.3)] flex flex-col overflow-hidden"
          >
            {/* Grab Handle */}
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <span className="w-10 h-1 rounded-full bg-slate-300" aria-hidden="true" />
            </div>

            <div className="px-4 pb-3 border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3
                  id="tech-note-sheet-title"
                  className="text-[15px] font-extrabold text-slate-900 truncate"
                >
                  {editingNote
                    ? 'Modifier la leçon terrain'
                    : 'Nouvelle leçon / méthode'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Savoir-faire métier hors machine unique
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsNoteModalOpen(false)}
                aria-label="Fermer"
                className="w-9 h-9 rounded-full bg-[#F2F4F7] text-slate-700 inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto flex-1">
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-700">
                  Titre de la leçon / procédure *
                </span>
                <input
                  type="text"
                  required
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Ex: Diagnostic dérive variateur ABB ACS580"
                  className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] text-sm font-bold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Domaine
                  </span>
                  <OneUISelect
                    value={draftCategory}
                    options={noteCategoryOptions}
                    onChange={setDraftCategory}
                    ariaLabel="Domaine technique"
                    sheetTitle="Choisir le domaine"
                    variant="field"
                  />
                </div>

                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Contexte / Tâche
                  </span>
                  <input
                    type="text"
                    value={draftTaskContext}
                    onChange={(e) => setDraftTaskContext(e.target.value)}
                    placeholder="Ex: Roulement / VFD"
                    className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-[#F8FAFC] text-xs font-semibold text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[11px] font-semibold text-slate-700">
                  Étapes, mesures & savoir-faire *
                </span>
                <textarea
                  rows={5}
                  required
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  placeholder="1) Consigner et vérifier VAT&#10;2) Mesurer valeurs cibles..."
                  className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-[#F8FAFC] text-xs text-slate-900 focus:border-[#0284C7] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-semibold text-[#BE123C]">
                  Avertissement Sécurité / LOTO (optionnel)
                </span>
                <input
                  type="text"
                  value={draftSafetyWarning}
                  onChange={(e) => setDraftSafetyWarning(e.target.value)}
                  placeholder="Ex: Attendre 5 min décharge bus DC avant ouverture"
                  className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-rose-200 bg-rose-50/50 text-xs font-semibold text-slate-900 focus:border-[#BE123C] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-semibold text-slate-700">
                  Mots-clés (séparés par virgule)
                </span>
                <input
                  type="text"
                  value={draftTagsText}
                  onChange={(e) => setDraftTagsText(e.target.value)}
                  placeholder="Ex: LOTO, Megger, SKF, 400V"
                  className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-[#F8FAFC] text-xs text-slate-900 focus:border-[#0284C7] focus:outline-none"
                />
              </label>
            </div>

            <div className="px-4 pt-3 pb-[calc(0.9rem+env(safe-area-inset-bottom,0px))] bg-[#F8FAFC] border-t border-slate-200/80 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsNoteModalOpen(false)}
                className="min-h-[44px] px-4 rounded-full bg-[#F2F4F7] text-xs font-bold text-slate-700 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] px-4 rounded-full bg-[#047857] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Enregistrer dans le Carnet</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
