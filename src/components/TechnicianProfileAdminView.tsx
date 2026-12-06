import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Bell,
  Camera,
  CheckCircle2,
  Clock,
  Cpu,
  HardDrive,
  Network,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Share2,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  UserCheck,
  Wifi,
} from 'lucide-react';
import {
  EngineeringRecord,
  LocalPeerSyncConfig,
  Machine,
  PeerPacketKind,
  PeerSyncPacket,
  PlantZone,
  ShiftType,
  SparePartCatalogueItem,
  TechKnowledgeNote,
  TechnicianProfile,
  WorkShiftLog,
} from '../domain/types';
import {
  computeWorkHoursSummary,
  formatTechnicianSignature,
} from '../domain/profileAndZonesLogic';
import {
  buildPeerSyncPacket,
  isPrivateLanHost,
  parseAndValidatePeerSyncPacket,
  serializePeerSyncPacket,
} from '../domain/peerSyncProtocol';
import {
  collectDeviceTelemetry,
  DeviceHardwareTelemetry,
  probeAndRequestCameraPermission,
  shareFilesOrTextNative,
} from '../platform/nativeBridge';
import { requestGmaoNotificationPermission as requestNativeNotificationPermission } from '../utils/nativeNotifications';
import { OneUISelect, SelectOption } from './OneUISelect';

interface TechnicianProfileAdminViewProps {
  profile: TechnicianProfile;
  zones: PlantZone[];
  workLogs: WorkShiftLog[];
  records: EngineeringRecord[];
  machines: Machine[];
  spareParts: SparePartCatalogueItem[];
  techNotes: TechKnowledgeNote[];
  localSyncConfig: LocalPeerSyncConfig;
  onSaveProfile: (next: TechnicianProfile) => Promise<void>;
  onAddWorkShiftLog: (draft: Omit<WorkShiftLog, 'id' | 'createdAt'>) => Promise<WorkShiftLog>;
  onDeleteWorkShiftLog: (id: string) => Promise<void>;
  onSaveLocalSyncConfig: (next: LocalPeerSyncConfig) => Promise<void>;
  onImportPeerPacket: (packet: PeerSyncPacket) => Promise<void>;
  onRequestPersistentStorage: () => Promise<void>;
  onNotify?: (msg: string) => void;
}

type ProfileSubTab = 'identity' | 'device' | 'lansync';

const SHIFT_LABELS: Record<ShiftType, string> = {
  MATIN_A: 'Équipe A · Matin (06h–14h)',
  MATIN: 'Équipe A · Matin (06h–14h)',
  APRES_MIDI_B: 'Équipe B · Après-midi (14h–22h)',
  APRES_MIDI: 'Équipe B · Après-midi (14h–22h)',
  NUIT_C: 'Équipe C · Nuit (22h–06h)',
  NUIT: 'Équipe C · Nuit (22h–06h)',
  JOUR_NORMAL: 'Journée Normale (08h–17h)',
  JOUR: 'Journée Normale (08h–17h)',
  ASTREINTE: 'Astreinte / Week-end',
};

const SHIFT_OPTIONS: SelectOption<ShiftType>[] = [
  { value: 'MATIN_A', badge: 'A · 06-14h', label: 'Équipe A · Matin (06h–14h)' },
  { value: 'APRES_MIDI_B', badge: 'B · 14-22h', label: 'Équipe B · Après-midi (14h–22h)' },
  { value: 'NUIT_C', badge: 'C · 22-06h', label: 'Équipe C · Nuit (22h–06h)' },
  { value: 'JOUR_NORMAL', badge: 'J · 08-17h', label: 'Journée Normale (08h–17h)' },
  { value: 'ASTREINTE', badge: 'AST', label: 'Astreinte / Week-end' },
];

const SYNC_MODE_OPTIONS: SelectOption<LocalPeerSyncConfig['mode']>[] = [
  {
    value: 'OFFLINE_ONLY',
    badge: 'Direct',
    label: 'Autonome + Partage Fichier Direct (Quick Share / Wi-Fi)',
  },
  {
    value: 'LAN_WIFI_HTTP',
    badge: 'Wi-Fi',
    label: 'Pair-à-Pair Wi-Fi Atelier (HTTP Local RFC1918)',
  },
  {
    value: 'LAN_FTP_LOCAL',
    badge: 'FTP/NAS',
    label: 'Serveur NAS / FTP Local Atelier (Intranet Usine)',
  },
];

const CARD_SURFACE_CLASS =
  'bg-white/95 border border-sky-900/[0.08] rounded-[26px] p-4 shadow-[0_8px_24px_-10px_rgba(3,105,161,0.12),0_1px_2px_rgba(15,23,42,0.04)]';

const FIELD_INPUT_CLASS =
  'mt-1 w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/15';

export const TechnicianProfileAdminView: React.FC<TechnicianProfileAdminViewProps> = ({
  profile,
  zones,
  workLogs,
  records,
  machines,
  spareParts,
  techNotes,
  localSyncConfig,
  onSaveProfile,
  onAddWorkShiftLog,
  onDeleteWorkShiftLog,
  onSaveLocalSyncConfig,
  onImportPeerPacket,
  onRequestPersistentStorage,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<ProfileSubTab>('identity');

  // -------------------------------------------------------------------------
  // Tab 1: Technician Profile Form + Work Hours & Overtime
  // -------------------------------------------------------------------------
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [employeeId, setEmployeeId] = useState(profile?.employeeId || '');
  const [role, setRole] = useState(profile?.role || '');
  const [department, setDepartment] = useState(profile?.department || '');
  const [companyName, setCompanyName] = useState(profile?.companyName || '');
  const [assignedZoneCode, setAssignedZoneCode] = useState(profile?.assignedZoneCode || 'Z-HYD-02');
  const [shiftLabel, setShiftLabel] = useState(profile?.shiftLabel || '');
  const [phoneExtension, setPhoneExtension] = useState(profile?.phoneExtension || '');
  const [certsText, setCertsText] = useState(
    Array.isArray(profile?.certifications) ? profile.certifications.join(', ') : ''
  );

  useEffect(() => {
    setFullName(profile?.fullName || '');
    setEmployeeId(profile?.employeeId || '');
    setRole(profile?.role || '');
    setDepartment(profile?.department || '');
    setCompanyName(profile?.companyName || '');
    setAssignedZoneCode(profile?.assignedZoneCode || 'Z-HYD-02');
    setShiftLabel(profile?.shiftLabel || '');
    setPhoneExtension(profile?.phoneExtension || '');
    setCertsText(
      Array.isArray(profile?.certifications) ? profile.certifications.join(', ') : ''
    );
  }, [profile]);

  const currentMonthPrefix = useMemo(() => new Date().toISOString().slice(0, 7), []);
  const hoursSummary = useMemo(
    () => computeWorkHoursSummary(workLogs, records, currentMonthPrefix),
    [workLogs, records, currentMonthPrefix]
  );

  const zoneOptions = useMemo<SelectOption<string>[]>(() => {
    if (zones.length === 0) {
      return [
        {
          value: assignedZoneCode || 'Z-HYD-02',
          badge: assignedZoneCode || 'Z-HYD-02',
          label: 'Zone Atelier Principale',
        },
      ];
    }
    return zones.map((z) => ({
      value: z.code,
      badge: z.code,
      label: z.name,
      description: z.building,
    }));
  }, [zones, assignedZoneCode]);

  // Quick Shift Pointage Form
  const [shiftDate, setShiftDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shiftType, setShiftType] = useState<ShiftType>('MATIN_A');
  const [regularHours, setRegularHours] = useState<string>('8');
  const [overtimeHours, setOvertimeHours] = useState<string>('2');
  const [shiftZone, setShiftZone] = useState(profile?.assignedZoneCode || 'Z-HYD-02');
  const [shiftNote, setShiftNote] = useState('');

  useEffect(() => {
    if (profile?.assignedZoneCode) {
      setShiftZone((prev) => prev || profile.assignedZoneCode);
    }
  }, [profile?.assignedZoneCode]);

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !employeeId.trim()) return;
    const certifications = certsText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);

    const nextProfile: TechnicianProfile = {
      ...profile,
      fullName: fullName.trim(),
      employeeId: employeeId.trim().toUpperCase(),
      role: role.trim() || 'Technicien Maintenance',
      department: department.trim() || 'Maintenance Industrielle',
      companyName: companyName.trim() || 'CIOB Industrie',
      assignedZoneCode: assignedZoneCode || 'Z-HYD-02',
      shiftLabel: shiftLabel.trim(),
      phoneExtension: phoneExtension.trim() || undefined,
      certifications,
      updatedAt: new Date().toISOString(),
    };
    await onSaveProfile(nextProfile);
    onNotify?.(
      `Profil enregistré : ${formatTechnicianSignature(nextProfile)} (pré-remplissage actif).`
    );
  };

  const handleAddShiftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const reg = Math.max(0, Math.min(24, Number(regularHours) || 0));
    const ot = Math.max(0, Math.min(16, Number(overtimeHours) || 0));
    await onAddWorkShiftLog({
      date: shiftDate,
      shiftType,
      regularHours: reg,
      overtimeHours: ot,
      zoneCode: shiftZone || profile.assignedZoneCode,
      note: shiftNote.trim() || undefined,
    });
    setShiftNote('');
    onNotify?.(`Pointage du ${shiftDate} enregistré (${reg}h + ${ot}h HS).`);
  };

  // -------------------------------------------------------------------------
  // Tab 2: Real Hardware Telemetry & Native Permissions
  // -------------------------------------------------------------------------
  const [telemetry, setTelemetry] = useState<DeviceHardwareTelemetry | null>(null);
  const [cameraStatus, setCameraStatus] = useState<string>('Non testée sur ce terminal');
  const [isRefreshingTelemetry, setIsRefreshingTelemetry] = useState(false);

  const refreshTelemetry = async () => {
    setIsRefreshingTelemetry(true);
    try {
      const data = await collectDeviceTelemetry();
      setTelemetry(data);
    } finally {
      setIsRefreshingTelemetry(false);
    }
  };

  useEffect(() => {
    void refreshTelemetry();
  }, []);

  const handleRequestNotifications = async () => {
    const res = await requestNativeNotificationPermission();
    await refreshTelemetry();
    onNotify?.(
      res === 'granted'
        ? 'Permission Notifications OS activée.'
        : `Statut Notifications : ${res}`
    );
  };

  const handleProbeCamera = async () => {
    setCameraStatus('Vérification capteur optique...');
    const res = await probeAndRequestCameraPermission();
    setCameraStatus(res.detail);
    onNotify?.(res.detail);
  };

  const handleRequestStoragePersist = async () => {
    await onRequestPersistentStorage();
    await refreshTelemetry();
    onNotify?.('Stockage persistant IndexedDB vérifié.');
  };

  // -------------------------------------------------------------------------
  // Tab 3: Local LAN / FTP / Colleague Peer Sync (Zero External Cloud)
  // -------------------------------------------------------------------------
  const [syncMode, setSyncMode] = useState<LocalPeerSyncConfig['mode']>(
    localSyncConfig?.mode || 'OFFLINE_ONLY'
  );
  const [lanHostIp, setLanHostIp] = useState(
    localSyncConfig?.lanHostIp || localSyncConfig?.localHostIp || '192.168.1.50'
  );
  const [lanPort, setLanPort] = useState(
    String(localSyncConfig?.lanPort ?? localSyncConfig?.port ?? 8080)
  );
  const [ftpSubPath, setFtpSubPath] = useState(
    localSyncConfig?.ftpSubPath || localSyncConfig?.ftpRootPath || '/gmao_sync/packets'
  );
  const [autoSyncOnWifi, setAutoSyncOnWifi] = useState(
    Boolean(localSyncConfig?.autoSyncOnWifi ?? localSyncConfig?.autoBroadcastAlertsOnLan)
  );

  useEffect(() => {
    setSyncMode(localSyncConfig?.mode || 'OFFLINE_ONLY');
    setLanHostIp(localSyncConfig?.lanHostIp || localSyncConfig?.localHostIp || '192.168.1.50');
    setLanPort(String(localSyncConfig?.lanPort ?? localSyncConfig?.port ?? 8080));
    setFtpSubPath(
      localSyncConfig?.ftpSubPath || localSyncConfig?.ftpRootPath || '/gmao_sync/packets'
    );
    setAutoSyncOnWifi(
      Boolean(localSyncConfig?.autoSyncOnWifi ?? localSyncConfig?.autoBroadcastAlertsOnLan)
    );
  }, [localSyncConfig]);

  const [peerKind, setPeerKind] = useState<PeerPacketKind>('SHIFT_HANDOFF');
  const [peerMessage, setPeerMessage] = useState(
    'Relève fin de poste : interventions du jour & alertes actives.'
  );
  const peerFileInputRef = useRef<HTMLInputElement | null>(null);

  const peerKindOptions = useMemo<SelectOption<PeerPacketKind>[]>(
    () => [
      {
        value: 'SHIFT_HANDOFF',
        badge: 'Relève',
        label: 'Relève d’équipe (15 derniers rapports & consignes)',
      },
      {
        value: 'ALERT_BROADCAST',
        badge: 'Alerte',
        label: 'Alerte Terrain Urgente (Machine en panne / Attente PR)',
      },
      {
        value: 'TECH_NOTE_SHARE',
        badge: `${techNotes.length} fiches`,
        label: `Carnet de Savoir-Faire complet (${techNotes.length} leçons)`,
      },
      {
        value: 'FULL_DELTA_SYNC',
        badge: 'Delta',
        label: 'Synchronisation Complète Parc + Zones + Stock + Rapports',
      },
    ],
    [techNotes.length]
  );

  const isIpValidPrivateLan = useMemo(() => isPrivateLanHost(lanHostIp), [lanHostIp]);

  const handleSaveLanConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isIpValidPrivateLan) {
      onNotify?.(
        'Adresse IP refusée : seule une IP réseau local privé (192.168.x.x, 10.x.x.x, .local) est autorisée.'
      );
      return;
    }
    const nextCfg: LocalPeerSyncConfig = {
      ...localSyncConfig,
      mode: syncMode,
      lanHostIp: lanHostIp.trim(),
      lanPort: Math.max(1, Math.min(65535, Number(lanPort) || 8080)),
      ftpSubPath: ftpSubPath.trim() || '/gmao-sync',
      autoSyncOnWifi,
    };
    await onSaveLocalSyncConfig(nextCfg);
    onNotify?.('Configuration réseau local LAN / FTP enregistrée.');
  };

  const handleSharePeerPacket = async () => {
    const packet = buildPeerSyncPacket({
      profile,
      kind: peerKind,
      targetZoneCode: profile.assignedZoneCode,
      message: peerMessage.trim() || 'Synchronisation collègue terrain',
      machines:
        peerKind === 'FULL_DELTA_SYNC' || peerKind === 'MACHINE_DOSSIER'
          ? machines
          : undefined,
      records:
        peerKind === 'FULL_DELTA_SYNC' ||
        peerKind === 'SHIFT_HANDOFF' ||
        peerKind === 'ALERT_BROADCAST'
          ? records.slice(0, 15)
          : undefined,
      spareParts: peerKind === 'FULL_DELTA_SYNC' ? spareParts : undefined,
      techNotes:
        peerKind === 'TECH_NOTE_SHARE' || peerKind === 'FULL_DELTA_SYNC'
          ? techNotes
          : undefined,
      zones: peerKind === 'FULL_DELTA_SYNC' ? zones : undefined,
    });

    const packetFile = serializePeerSyncPacket(packet);

    const res = await shareFilesOrTextNative({
      title: `Paquet Collègue GMAO (${peerKind}) — ${profile.fullName}`,
      text: `[${profile.companyName}] Paquet GMAO LAN de ${formatTechnicianSignature(
        profile
      )} : ${peerMessage}`,
      files: [packetFile],
    });

    if (res.method === 'DOWNLOAD_FALLBACK' || res.method === 'download') {
      onNotify?.(`Paquet collègue « ${packetFile.name} » généré et téléchargé.`);
    } else if (res.method === 'CLIPBOARD_FALLBACK' || res.method === 'clipboard') {
      onNotify?.('Résumé du paquet copié dans le presse-papiers.');
    } else {
      onNotify?.('Paquet collègue partagé via le système Android / Wi-Fi.');
    }
  };

  const handleImportPeerFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rawText = await file.text();
      const validation = parseAndValidatePeerSyncPacket(rawText);
      if (!validation.ok || !validation.packet) {
        onNotify?.(validation.error || 'Fichier collègue invalide.');
        return;
      }
      await onImportPeerPacket(validation.packet);
      onNotify?.(
        `Paquet reçu de ${validation.packet.senderName} (${validation.packet.senderEmployeeId}) fusionné avec succès.`
      );
    } catch {
      onNotify?.('Erreur lors de la lecture du paquet collègue.');
    } finally {
      if (peerFileInputRef.current) peerFileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-3 pb-6">
      {/* =====================================================================
       * STICKY SAMSUNG ONE UI 8 CAPSULE SUB-TAB BAR
       * ===================================================================== */}
      <div className="sticky top-[62px] z-20 rounded-[24px] p-2 bg-white/88 backdrop-blur-2xl backdrop-saturate-180 border border-white/95 ring-1 ring-slate-900/[0.08] shadow-[0_12px_26px_-10px_rgba(15,23,42,0.14)]">
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-full bg-[#F2F4F7]">
          <button
            type="button"
            onClick={() => setSubTab('identity')}
            className={`min-h-[38px] px-2 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'identity'
                ? 'bg-[#0369A1] text-white shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Profil</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('device')}
            className={`min-h-[38px] px-2 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'device'
                ? 'bg-[#0F766E] text-white shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span>Appareil</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('lansync')}
            className={`min-h-[38px] px-2 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'lansync'
                ? 'bg-[#047857] text-white shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <Wifi className="w-3.5 h-3.5 shrink-0" />
            <span>Sync LAN</span>
          </button>
        </div>
      </div>

      {/* ===================================================================
       * SUB-TAB 1: TECHNICIAN IDENTITY + WORK HOURS & OVERTIME
       * =================================================================== */}
      {subTab === 'identity' && (
        <div className="space-y-3">
          {/* Technician Identity Card — Native One UI Surface (Light Crisp / Dark Frosted) */}
          <div className={`${CARD_SURFACE_CLASS} space-y-3`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#E0F2FE] text-[#0369A1] flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-mono font-bold text-slate-500 uppercase tracking-wide tabular-nums">
                    {profile.employeeId} · Node {profile.deviceId}
                  </div>
                  <h3 className="text-[16px] font-extrabold text-slate-900 leading-snug truncate">
                    {profile.fullName}
                  </h3>
                  <p className="text-xs text-slate-600 truncate">
                    {profile.role} · {profile.companyName}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#E0F2FE] text-[#0369A1] font-mono text-[10px] font-extrabold shrink-0">
                {profile.assignedZoneCode}
              </span>
            </div>

            <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-slate-500">Signature auto rapports A4</span>
              <span className="font-mono font-bold text-[#047857]">
                {formatTechnicianSignature(profile)}
              </span>
            </div>

            {Array.isArray(profile.certifications) && profile.certifications.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {profile.certifications.slice(0, 5).map((cert) => (
                  <span
                    key={cert}
                    className="px-2.5 py-0.5 rounded-full bg-[#F2F4F7] border border-slate-200/70 text-[10px] font-semibold text-slate-700"
                  >
                    {cert}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Work Hours & Overtime Dashboard */}
          <div className={`${CARD_SURFACE_CLASS} space-y-3.5`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#0369A1]">
                  Temps de Travail & Heures Supplémentaires
                </span>
                <h3 className="text-[15px] font-extrabold text-slate-900 mt-0.5">
                  Bilan Pointage & Heures Terrain GMAO
                </h3>
              </div>
              <div className="w-9 h-9 rounded-2xl bg-[#E0F2FE] text-[#0369A1] flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                <div className="text-[11px] font-semibold text-slate-500">Jours Travaillés</div>
                <div className="text-base font-mono font-extrabold text-slate-900 mt-0.5 tabular-nums">
                  {hoursSummary.totalDaysWorked} j{' '}
                  <span className="text-[11px] font-semibold text-[#0369A1]">
                    ({hoursSummary.currentMonthDays} ce mois)
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80">
                <div className="text-[11px] font-semibold text-slate-500">Heures Normales</div>
                <div className="text-base font-mono font-extrabold text-slate-900 mt-0.5 tabular-nums">
                  {hoursSummary.totalRegularHours} h
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200/80">
                <div className="text-[11px] font-semibold text-[#B45309]">
                  Heures Suppl. (HS)
                </div>
                <div className="text-base font-mono font-extrabold text-slate-900 mt-0.5 tabular-nums">
                  +{hoursSummary.totalOvertimeHours} h{' '}
                  <span className="text-[11px] font-semibold text-[#B45309]">
                    (Total {hoursSummary.totalHours}h)
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-emerald-50/80 border border-emerald-200/80">
                <div className="text-[11px] font-semibold text-[#047857]">
                  Heures Terrain GMAO
                </div>
                <div className="text-base font-mono font-extrabold text-slate-900 mt-0.5 tabular-nums">
                  {hoursSummary.loggedInterventionHours} h{' '}
                  <span className="text-[11px] font-semibold text-[#047857]">
                    ({records.length} fiches)
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Shift Pointage Form */}
            <form
              onSubmit={handleAddShiftSubmit}
              className="pt-3 border-t border-slate-200/80 space-y-2.5"
            >
              <div className="text-xs font-extrabold text-slate-800">
                Pointer une journée ou un poste
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[11px] font-bold text-slate-700">Date</span>
                  <input
                    type="date"
                    value={shiftDate}
                    onChange={(e) => setShiftDate(e.target.value)}
                    className={`${FIELD_INPUT_CLASS} font-mono`}
                  />
                </label>

                <div>
                  <span className="block text-[11px] font-bold text-slate-700 mb-1">
                    Équipe / Poste
                  </span>
                  <OneUISelect
                    variant="field"
                    size="md"
                    ariaLabel="Équipe / Poste"
                    sheetTitle="Sélectionner l’équipe"
                    value={shiftType}
                    options={SHIFT_OPTIONS}
                    onChange={(v) => setShiftType(v as ShiftType)}
                  />
                </div>

                <label className="block">
                  <span className="text-[11px] font-bold text-slate-700">
                    Heures Normales (h)
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="24"
                    value={regularHours}
                    onChange={(e) => setRegularHours(e.target.value)}
                    className={`${FIELD_INPUT_CLASS} font-mono tabular-nums`}
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] font-bold text-[#B45309]">
                    Heures Suppl. HS (h)
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="16"
                    value={overtimeHours}
                    onChange={(e) => setOvertimeHours(e.target.value)}
                    className={`${FIELD_INPUT_CLASS} font-mono tabular-nums`}
                  />
                </label>
              </div>

              <div>
                <span className="block text-[11px] font-bold text-slate-700 mb-1">
                  Zone d’intervention du poste
                </span>
                <OneUISelect
                  variant="field"
                  size="md"
                  ariaLabel="Zone du poste"
                  sheetTitle="Zone du poste pointé"
                  value={shiftZone}
                  options={zoneOptions}
                  onChange={setShiftZone}
                />
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <input
                  type="text"
                  value={shiftNote}
                  onChange={(e) => setShiftNote(e.target.value)}
                  placeholder="Note de poste (ex: Astreinte ELV-06)..."
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-full border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-[#0284C7]"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-full bg-[#0369A1] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 shadow-xs hover:opacity-95 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Pointer
                </button>
              </div>
            </form>

            {/* Recent Shift Logs */}
            {workLogs.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
                <div className="text-[11px] font-bold text-slate-500">
                  Derniers pointages enregistrés ({workLogs.length})
                </div>
                {workLogs.slice(0, 6).map((log) => (
                  <div
                    key={log.id}
                    className="px-3 py-2.5 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                          {log.date}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-bold text-slate-700 tabular-nums">
                          {log.regularHours}h
                        </span>
                        {log.overtimeHours > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[#B45309] text-[10px] font-extrabold tabular-nums">
                            +{log.overtimeHours}h HS
                          </span>
                        )}
                        <span className="text-[10px] font-mono font-semibold text-slate-500">
                          {log.zoneCode} · {SHIFT_LABELS[log.shiftType] || log.shiftType}
                        </span>
                      </div>
                      {log.note && (
                        <p className="text-[11px] text-slate-600 truncate mt-0.5">{log.note}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteWorkShiftLog(log.id)}
                      className="min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center text-slate-400 hover:text-[#BE123C] hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                      title="Supprimer ce pointage"
                      aria-label={`Supprimer le pointage du ${log.date}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Technician Identity & Company Form */}
          <form onSubmit={handleSaveIdentity} className={`${CARD_SURFACE_CLASS} space-y-3`}>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#0369A1]">
                Identité Technicien & Affectation Usine
              </span>
              <h3 className="text-[15px] font-extrabold text-slate-900 mt-0.5">
                Paramètres Utilisateur & Pré-remplissage A4
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[11px] font-bold text-slate-700">Nom & Prénom *</span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={FIELD_INPUT_CLASS}
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-bold text-slate-700">Matricule / ID *</span>
                <input
                  type="text"
                  required
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  className={`${FIELD_INPUT_CLASS} font-mono uppercase`}
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-bold text-slate-700">Entreprise / Usine</span>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className={FIELD_INPUT_CLASS}
                />
              </label>

              <div>
                <span className="block text-[11px] font-bold text-slate-700 mb-1">
                  Zone Usine Affectée
                </span>
                <OneUISelect
                  variant="field"
                  size="md"
                  ariaLabel="Zone Usine Affectée"
                  sheetTitle="Zone d’affectation principale"
                  value={assignedZoneCode}
                  options={zoneOptions}
                  onChange={setAssignedZoneCode}
                />
              </div>

              <label className="block">
                <span className="text-[11px] font-bold text-slate-700">Fonction / Rôle</span>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className={FIELD_INPUT_CLASS}
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-bold text-slate-700">Service / Département</span>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className={FIELD_INPUT_CLASS}
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-bold text-slate-700">Poste / Équipe</span>
                <input
                  type="text"
                  value={shiftLabel}
                  onChange={(e) => setShiftLabel(e.target.value)}
                  className={FIELD_INPUT_CLASS}
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-bold text-slate-700">Téléphone / DECT</span>
                <input
                  type="text"
                  value={phoneExtension}
                  onChange={(e) => setPhoneExtension(e.target.value)}
                  placeholder="Ex: Poste 412 / DECT"
                  className={FIELD_INPUT_CLASS}
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[11px] font-bold text-slate-700">
                Habilitations & Certifications (séparées par virgule)
              </span>
              <input
                type="text"
                value={certsText}
                onChange={(e) => setCertsText(e.target.value)}
                placeholder="Ex: Habilitation BR/BC/B2V, LOTO ISO 14118, ATEX"
                className={FIELD_INPUT_CLASS}
              />
            </label>

            <button
              type="submit"
              className="w-full min-h-[46px] rounded-full bg-[#0369A1] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm hover:opacity-95 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Enregistrer Profil & Activer Pré-remplissage
            </button>
          </form>
        </div>
      )}

      {/* ===================================================================
       * SUB-TAB 2: DEVICE HARDWARE TELEMETRY & NATIVE OS PERMISSIONS
       * =================================================================== */}
      {subTab === 'device' && (
        <div className="space-y-3">
          {/* Hardware Telemetry Card */}
          <div className={`${CARD_SURFACE_CLASS} space-y-3.5`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
                  Télémétrie Matérielle & Capacités PWA
                </span>
                <h3 className="text-[15px] font-extrabold text-slate-900 mt-0.5">
                  Diagnostic Terminal ({profile.deviceAlias})
                </h3>
              </div>
              <button
                type="button"
                onClick={refreshTelemetry}
                disabled={isRefreshingTelemetry}
                className="min-h-[38px] px-3 rounded-full bg-[#F2F4F7] border border-slate-200/80 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRefreshingTelemetry ? 'animate-spin' : ''}`}
                />
                Actualiser
              </button>
            </div>

            {telemetry && (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-[#047857] flex items-center justify-center shrink-0">
                    <BatteryCharging className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-500">Batterie</div>
                    <div className="text-xs font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
                      {telemetry.batteryLevelPercent !== null
                        ? `${telemetry.batteryLevelPercent}% ${
                            telemetry.batteryCharging ? '⚡' : ''
                          }`
                        : 'Gérée par OS'}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#E0F2FE] text-[#0369A1] flex items-center justify-center shrink-0">
                    <Cpu className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-500">CPU / RAM</div>
                    <div className="text-xs font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
                      {telemetry.hardwareConcurrency || '?'} cœurs ·{' '}
                      {telemetry.deviceMemoryGb ? `${telemetry.deviceMemoryGb} Go` : 'Auto'}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-violet-50 text-[#6D28D9] flex items-center justify-center shrink-0">
                    <HardDrive className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-500">
                      Coffre IndexedDB
                    </div>
                    <div className="text-xs font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
                      {(telemetry.storageUsageBytes / (1024 * 1024)).toFixed(2)} Mo
                    </div>
                    <div className="text-[10px] font-semibold text-[#047857]">
                      {telemetry.storagePersisted ? 'Persistant ✓' : 'Mode standard'}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-50 text-[#B45309] flex items-center justify-center shrink-0">
                    <Share2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-500">Partage OS</div>
                    <div className="text-xs font-mono font-extrabold text-slate-900 mt-0.5">
                      {telemetry.canShareFiles
                        ? 'Web Share L2 ✓'
                        : telemetry.canShare
                        ? 'Web Share Texte ✓'
                        : 'Export Direct'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Samsung One UI Grouped Settings List for Hardware Permissions */}
          <div className="bg-white/95 border border-sky-900/[0.08] rounded-[26px] overflow-hidden shadow-[0_8px_24px_-10px_rgba(3,105,161,0.12),0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="px-4 pt-4 pb-2.5 border-b border-slate-200/70">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
                Autorisations Matérielles & Intégration Android
              </span>
              <h3 className="text-[15px] font-extrabold text-slate-900 mt-0.5">
                Contrôles Système du Terminal
              </h3>
            </div>

            <div className="divide-y divide-slate-200/70">
              <button
                type="button"
                onClick={handleRequestStoragePersist}
                className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-emerald-50 text-[#047857] flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-[13px] font-extrabold text-slate-900">
                      Verrouiller le Stockage Persistant
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Protège la base IndexedDB et les PDF joints contre la purge OS
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#047857] font-mono text-[10px] font-extrabold shrink-0">
                  {telemetry?.storagePersisted ? 'ACTIF ✓' : 'Activer'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleRequestNotifications}
                className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-[#E0F2FE] text-[#0369A1] flex items-center justify-center shrink-0 mt-0.5">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-[13px] font-extrabold text-slate-900">
                      Notifications Système & Barre d’état
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Alertes PM échues, ruptures stock SKU et attentes critiques
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#E0F2FE] border border-sky-200 text-[#0369A1] font-mono text-[10px] font-extrabold shrink-0">
                  {telemetry?.notificationPermission || 'Vérifier'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleProbeCamera}
                className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-amber-50 text-[#B45309] flex items-center justify-center shrink-0 mt-0.5">
                    <Camera className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-[13px] font-extrabold text-slate-900">
                      Accès Caméra Optique (Scanner QR Machine)
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{cameraStatus}</div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[#B45309] font-mono text-[10px] font-extrabold shrink-0">
                  Tester
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
       * SUB-TAB 3: LOCAL LAN / WI-FI / FTP PEER SYNC (ZERO EXTERNAL CLOUD)
       * =================================================================== */}
      {subTab === 'lansync' && (
        <div className="space-y-3">
          {/* 1-Tap Colleague Peer Packet Share & Import */}
          <div className={`${CARD_SURFACE_CLASS} space-y-3.5`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#047857]">
                  Partage Pair-à-Pair Collègue (Zéro Cloud Externe)
                </span>
                <h3 className="text-[15px] font-extrabold text-slate-900 mt-0.5">
                  Envoyer une Relève, Alerte ou Dossier
                </h3>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Génère un paquet signé <code className="font-mono">.gmao.peer.json</code> pour
                  Quick Share, Wi-Fi Direct, WhatsApp ou Drive.
                </p>
              </div>
              <div className="w-9 h-9 rounded-2xl bg-emerald-50 text-[#047857] flex items-center justify-center shrink-0">
                <Radio className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <span className="block text-[11px] font-bold text-slate-700 mb-1">
                  Type de paquet à transmettre au collègue
                </span>
                <OneUISelect
                  variant="field"
                  size="md"
                  ariaLabel="Type de paquet pair"
                  sheetTitle="Contenu du paquet collègue"
                  value={peerKind}
                  options={peerKindOptions}
                  onChange={(v) => setPeerKind(v as PeerPacketKind)}
                />
              </div>

              <label className="block">
                <span className="text-[11px] font-bold text-slate-700">
                  Message / Consigne pour le collègue
                </span>
                <input
                  type="text"
                  value={peerMessage}
                  onChange={(e) => setPeerMessage(e.target.value)}
                  className={FIELD_INPUT_CLASS}
                />
              </label>

              <div className="grid grid-cols-1 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handleSharePeerPacket}
                  className="w-full min-h-[46px] px-4 rounded-full bg-[#047857] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm hover:opacity-95 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  Partager au Collègue (Android Share / Wi-Fi / WhatsApp)
                </button>

                <input
                  ref={peerFileInputRef}
                  type="file"
                  accept=".json,.peer.json"
                  onChange={handleImportPeerFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => peerFileInputRef.current?.click()}
                  className="w-full min-h-[44px] px-4 rounded-full bg-[#F2F4F7] text-slate-800 border border-slate-200/80 text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-slate-200/70 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Importer un paquet collègue (.gmao.peer.json)
                </button>
              </div>
            </div>
          </div>

          {/* Local LAN / Wi-Fi / FTP Configuration */}
          <form onSubmit={handleSaveLanConfig} className={`${CARD_SURFACE_CLASS} space-y-3.5`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#0369A1]">
                  Réseau Local Usine (Intranet RFC1918)
                </span>
                <h3 className="text-[15px] font-extrabold text-slate-900 mt-0.5">
                  Passerelle Wi-Fi Locale / Dossier FTP Atelier
                </h3>
              </div>
              <div className="w-9 h-9 rounded-2xl bg-[#E0F2FE] text-[#0369A1] flex items-center justify-center shrink-0">
                <Network className="w-4 h-4" />
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-bold text-slate-700 mb-1">
                Mode de synchronisation locale
              </span>
              <OneUISelect
                variant="field"
                size="md"
                ariaLabel="Mode de synchronisation locale"
                sheetTitle="Mode de synchronisation LAN"
                value={syncMode}
                options={SYNC_MODE_OPTIONS}
                onChange={(v) => setSyncMode(v as LocalPeerSyncConfig['mode'])}
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="col-span-2 block">
                <span className="text-[11px] font-bold text-slate-700">
                  IP Hôte Local / NAS (Privée)
                </span>
                <input
                  type="text"
                  value={lanHostIp}
                  onChange={(e) => setLanHostIp(e.target.value)}
                  placeholder="192.168.1.50"
                  className={`${FIELD_INPUT_CLASS} font-mono ${
                    isIpValidPrivateLan ? '' : 'border-rose-400 text-[#BE123C]'
                  }`}
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-bold text-slate-700">Port</span>
                <input
                  type="number"
                  min="1"
                  max="65535"
                  value={lanPort}
                  onChange={(e) => setLanPort(e.target.value)}
                  className={`${FIELD_INPUT_CLASS} font-mono tabular-nums`}
                />
              </label>
            </div>

            {!isIpValidPrivateLan && (
              <div className="px-3 py-2 rounded-2xl bg-rose-50 border border-rose-200 text-[11px] text-[#BE123C] font-bold">
                Sécurité : seules les adresses LAN privées (192.168.x.x, 10.x.x.x, 172.16–31.x.x ou
                .local) sont acceptées.
              </div>
            )}

            <label className="block">
              <span className="text-[11px] font-bold text-slate-700">
                Chemin dossier partagé FTP / SMB
              </span>
              <input
                type="text"
                value={ftpSubPath}
                onChange={(e) => setFtpSubPath(e.target.value)}
                className={`${FIELD_INPUT_CLASS} font-mono`}
              />
            </label>

            <label className="min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-slate-800">
                Préparer le paquet delta automatiquement sur Wi-Fi atelier
              </span>
              <input
                type="checkbox"
                checked={autoSyncOnWifi}
                onChange={(e) => setAutoSyncOnWifi(e.target.checked)}
                className="w-4 h-4 accent-[#0369A1] shrink-0"
              />
            </label>

            {/* Trusted Peer Colleagues */}
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-bold text-slate-600">
                Pairs & Postes Collègues Déclarés sur le LAN (
                {(localSyncConfig?.trustedPeers || []).length})
              </div>
              {(localSyncConfig?.trustedPeers || []).map((peer) => (
                <div
                  key={peer.id}
                  className="px-3 py-2.5 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-extrabold text-slate-900 truncate">{peer.alias}</div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">
                      {peer.role} · {peer.ipAddress}
                    </div>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" />
                </div>
              ))}
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] rounded-full bg-[#0369A1] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm hover:opacity-95 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Enregistrer Configuration Réseau Local
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
