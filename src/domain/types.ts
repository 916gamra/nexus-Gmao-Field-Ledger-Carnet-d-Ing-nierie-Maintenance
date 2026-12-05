export type RecordType = 'corrective' | 'preventive' | 'note';

export type RecordStatus =
  | 'Opérationnel'
  | 'Sous surveillance'
  | 'En attente pièce'
  | 'Référence Technique';

export type AuditActionType =
  | 'RECORD_CREATED'
  | 'RECORD_UPDATED'
  | 'RECORD_APPROVED'
  | 'RECORD_NEW_REVISION'
  | 'RECORD_DELETED'
  | 'MACHINE_CREATED'
  | 'MACHINE_UPDATED'
  | 'MACHINE_DELETED'
  | 'LOTO_SAFETY_UPDATED'
  | 'BACKUP_IMPORTED';

export interface AuditLogEntry {
  id: string;
  timestamp: string; // ISO-8601
  actor: string;
  action: AuditActionType;
  targetCode: string; // e.g., ELV-06 or GMAO-RPT-2026-001
  summary: string;
}

export type MachineSubSystemCode = 'SYS-CTRL' | 'SYS-PWR' | 'SYS-MECH';

export type CriticalityClass = 'A' | 'B' | 'C';

export type IsoPmActivityCode = 'INS' | 'MON' | 'LUB' | 'CLN' | 'ADJ' | 'RPL';

export type PmStrategyType = 'SYSTEMATIC' | 'CBM';

export type MachineConditionType = 'SHUTDOWN' | 'RUNNING';

export type SparePartDomainPrefix = '10' | '20' | '30'; // 10=Mécanique, 20=Électrique/Auto, 30=Hydraulique/Pneumatique

export interface SparePartCatalogueItem {
  sku: string; // e.g. '20-01-0001' or '10-02-0014'
  domainPrefix: SparePartDomainPrefix;
  groupNoun: string; // Layer 1 (Noun): e.g. 'ROULEMENT', 'COURROIE', 'FUSIBLE'
  typeModifier: string; // Layer 2 (Modifier): e.g. 'A BILLES', 'TRAPEZOIDALE', 'DC FORME U'
  designationSpecs: string; // Layer 3 (Specs): e.g. '6205-2RS (25x52x15mm)', 'PROFIL A - L:940mm (A37)'
  oemStandard: string; // Layer 4 (OEM/DIN): e.g. 'SKF 6205-2RS1', 'DIN 43560'
  shortDescription: string; // Canonical generated eCl@ss description
  warehouseBin: string; // e.g. 'Zone 20 - Rack 01 - Bin 0001'
  stockQty: number;
  reorderPoint: number;
  criticality: CriticalityClass;
  linkedMachineTags: string[]; // Functional location tags using this SKU
}

export interface MachineBomNode {
  id: string;
  tag: string; // IEC 81346 Functional Location Tag, e.g., 'PRM11-PWR-M01'
  machineId: string;
  subSystem: MachineSubSystemCode;
  templateId?: string; // e.g., 'TPL-MTR-3PH'
  name: string; // e.g., 'Moteur principal entraînement volant 380V'
  category: string; // e.g., 'Moteur Électrique', 'Chargeur 48V', 'Vérin Hydraulique'
  criticality: CriticalityClass;
  nameplateSpecs: Record<string, string>; // e.g., { 'Puissance': '5.5 kW', 'Tension': '380V AC', 'In': '11.5 A' }
  subUnits: string[]; // Maintainable items inside this assembly
  linkedSparePartSkus: string[]; // Linked SKUs from SparePartCatalogueItem
  failureCount: number;
  cumulativeDowntimeMinutes: number;
  lastFailureDate?: string;
  source: 'TEMPLATE' | 'REVERSE_CM'; // Installed via template or discovered via Reverse Engineering CM
}

export interface MachinePmPlanItem {
  id: string;
  taskCode: string; // e.g., 'PM-MTR-MON-01'
  machineId: string;
  bomNodeTag: string; // Target Functional Location Tag, e.g., 'PRM11-PWR-M01'
  isoActivity: IsoPmActivityCode; // INS | MON | LUB | CLN | ADJ | RPL
  strategy: PmStrategyType; // SYSTEMATIC | CBM
  title: string;
  frequencyValue: number;
  frequencyUnit: 'DAYS' | 'HOURS' | 'CYCLES';
  machineCondition: MachineConditionType; // SHUTDOWN | RUNNING
  acceptanceCriteria: string; // e.g., 'Température < 70°C, I < 11.5 A, Isolement > 50 MΩ'
  linkedSparePartSku?: string;
}

export interface Machine {
  id: string;
  code: string;
  name: string;
  family: string;
  zone?: string;
  serialNumber?: string;
  manufacturer?: string;
  powerRating?: string;
  bomNodes?: MachineBomNode[];
  pmPlans?: MachinePmPlanItem[];
  createdAt: string;
  updatedAt: string;
}

export interface RcaRow {
  id: string;
  comp: string; // Question 1: Maintainable Item / Sub-unit label
  constat: string; // Question 2 & 3 narrative: Failure Mode + Root Cause observation
  impact: string; // Operational impact & Question 4 action summary
  // ISO 14224 Structured 4-Question Matrix Fields
  subSystem?: MachineSubSystemCode;
  bomNodeTag?: string; // Functional Location Tag (e.g. 'ELV06-PWR-CHR01')
  failureModeCode?: string; // ISO 14224 Failure Mode (e.g. 'SHC', 'ISO', 'ELP', 'VIB', 'OVH', 'FTS')
  failureCauseCode?: string; // ISO 14224 Failure Cause (e.g. 'WEA', 'MCH', 'LUB', 'OVL', 'MNT')
  maintenanceActionCode?: string; // ISO 14224 Action (e.g. 'RPL', 'REP', 'ADJ', 'CLN', 'LOTO')
  sparePartSku?: string; // Linked Spare Part SKU consumed/replaced
  sparePartQty?: number;
}

export interface CustomField {
  id: string;
  label: string;
  value: string;
}

export interface EngineeringRecord {
  id: string;
  refNumber: string;
  machineId: string;
  type: RecordType;
  date: string; // YYYY-MM-DD
  title: string;
  status: RecordStatus;
  downtime?: string; // Durée d'arrêt équipement (Asset Downtime)
  interventionDuration?: string; // Durée effective d'intervention technique (Work Duration)
  technician?: string;
  summary: string;
  rca: RcaRow[];
  actions: string;
  recommendations: string;
  safetyNote?: string;
  customFields: CustomField[];
  revision?: number; // Default 1; incremented when creating a revision from an approved record
  isApproved?: boolean; // Read-only once approved; editing spawns a new Revision (Rev. N+1)
  approvedAt?: string; // ISO-8601 timestamp
  approvedBy?: string; // Approver / Engineer signature
  createdAt: string;
  updatedAt: string;
}

export interface LedgerBackupPayload {
  schemaVersion: '2.2' | '2.1' | '2.0';
  app: 'GMAO Field Ledger';
  exportedAt: string;
  machines: Machine[];
  records: EngineeringRecord[];
  spareParts?: SparePartCatalogueItem[];
  auditLogs?: AuditLogEntry[];
}

export interface EncryptedBackupEnvelope {
  encrypted: true;
  schemaVersion: '2.2' | '2.1';
  app: 'GMAO Field Ledger';
  kdf: 'PBKDF2-SHA256';
  cipher: 'AES-256-GCM';
  iterations: number;
  saltBase64: string;
  ivBase64: string;
  ciphertextBase64: string;
  exportedAt: string;
}

export interface RecordFilterCriteria {
  machineId: string; // 'ALL' or machine.id
  family: string; // 'ALL' or machine.family
  type: 'ALL' | RecordType;
  status: 'ALL' | RecordStatus;
  month?: string; // 'ALL' or 'YYYY-MM'
  searchQuery: string;
}

export interface MonthlyRecordGroup {
  monthKey: string; // 'YYYY-MM'
  label: string; // e.g., 'Novembre 2026'
  records: EngineeringRecord[];
  correctiveCount: number;
  preventiveCount: number;
  noteCount: number;
  approvedCount: number;
}

export interface DashboardStatsSummary {
  totalRecords: number;
  totalMachines: number;
  correctiveCount: number;
  preventiveCount: number;
  noteCount: number;
  approvedCount: number;
  pendingApprovalCount: number;
  operationalMachinesCount: number;
  surveillanceCount: number;
  waitingPartsCount: number;
  totalDowntimeMinutes: number;
  totalWorkMinutes: number;
  totalDowntimeFormatted: string;
  totalWorkDurationFormatted: string;
  preventiveRatioPercent: number;
  monthlyBreakdown: Array<{
    monthKey: string;
    label: string;
    total: number;
    corrective: number;
    preventive: number;
    note: number;
  }>;
  machineActivity: Array<{
    machine: Machine;
    totalRecords: number;
    correctiveCount: number;
    preventiveCount: number;
    noteCount: number;
    lastDate: string | null;
    latestStatus: RecordStatus;
  }>;
  recentRecords: EngineeringRecord[];
}

export const EQUIPMENT_FAMILY_SUGGESTIONS: readonly string[] = [
  'Chariot Élévateur',
  'Riveteuse',
  'Poinçonneuse',
  'Presse Hydraulique',
  'Presse Mécanique',
  'Laser Fibre',
  'Compresseur',
  'Pont Roulant',
  'Groupe Hydraulique',
  'Automate / Armoire PLC',
] as const;

export const RECORD_STATUS_OPTIONS: readonly RecordStatus[] = [
  'Opérationnel',
  'Sous surveillance',
  'En attente pièce',
  'Référence Technique',
] as const;
