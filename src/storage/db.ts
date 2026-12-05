import {
  AuditLogEntry,
  EngineeringRecord,
  Machine,
  SparePartCatalogueItem,
} from '../domain/types';
import { SEED_MACHINES, SEED_RECORDS } from '../domain/seedData';
import { createAuditLogEntry } from '../domain/ledgerLogic';
import { INITIAL_SPARE_PARTS_CATALOGUE } from '../domain/isoCatalog';

const DB_NAME = 'gmao_field_ledger_idb_v2';
const DB_VERSION = 3; // v1 -> v2 (audit + status index) -> v3 (eCl@ss spare_parts store)
const STORE_MACHINES = 'machines';
const STORE_RECORDS = 'records';
const STORE_AUDIT = 'audit_logs';
const STORE_SPARE_PARTS = 'spare_parts';

const LS_MACHINES_KEY = 'gmao_eng_machines_v2';
const LS_RECORDS_KEY = 'gmao_eng_records_v2';
const LS_AUDIT_KEY = 'gmao_eng_audit_v2';
const LS_SPARE_PARTS_KEY = 'gmao_spare_parts_catalogue_v2';
const LS_SEEDED_KEY = 'gmao_eng_seeded_v2';
const MAX_LOCALSTORAGE_MIRROR_BYTES = 2 * 1024 * 1024; // 2 MB safety ceiling

export type StorageBackendType = 'IndexedDB' | 'localStorage';

export interface PersistentStorageDiagnostics {
  persisted: boolean;
  supported: boolean;
  usageBytes: number;
  quotaBytes: number;
}

let writeQueue: Promise<StorageBackendType> = Promise.resolve('IndexedDB');

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB non disponible'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const oldVersion = event.oldVersion;

      // Migration v0 -> v1: core machines and records stores
      if (oldVersion < 1) {
        if (!db.objectStoreNames.contains(STORE_MACHINES)) {
          db.createObjectStore(STORE_MACHINES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_RECORDS)) {
          const recordStore = db.createObjectStore(STORE_RECORDS, { keyPath: 'id' });
          recordStore.createIndex('by_machine', 'machineId', { unique: false });
          recordStore.createIndex('by_date', 'date', { unique: false });
        }
      }

      // Migration v1 -> v2: immutable audit trail store + status index
      if (oldVersion < 2) {
        if (!db.objectStoreNames.contains(STORE_AUDIT)) {
          const auditStore = db.createObjectStore(STORE_AUDIT, { keyPath: 'id' });
          auditStore.createIndex('by_timestamp', 'timestamp', { unique: false });
        }
        if (db.objectStoreNames.contains(STORE_RECORDS) && request.transaction) {
          const recordStore = request.transaction.objectStore(STORE_RECORDS);
          if (!recordStore.indexNames.contains('by_status')) {
            recordStore.createIndex('by_status', 'status', { unique: false });
          }
        }
      }

      // Migration v2 -> v3: dedicated eCl@ss / ISO 8000 spare parts catalogue store
      if (oldVersion < 3) {
        if (!db.objectStoreNames.contains(STORE_SPARE_PARTS)) {
          const spareStore = db.createObjectStore(STORE_SPARE_PARTS, { keyPath: 'sku' });
          spareStore.createIndex('by_domain', 'domainPrefix', { unique: false });
        }
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Erreur ouverture IndexedDB'));
  });
}

function readAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(storeName)) {
      resolve([]);
      return;
    }
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Atomically replaces `machines`, `records`, `audit_logs`, and `spare_parts`
 * inside a single readwrite IndexedDB transaction.
 */
function replaceAllStoresAtomic(
  db: IDBDatabase,
  machines: ReadonlyArray<Machine>,
  records: ReadonlyArray<EngineeringRecord>,
  auditLogs: ReadonlyArray<AuditLogEntry>,
  spareParts: ReadonlyArray<SparePartCatalogueItem>
): Promise<void> {
  return new Promise((resolve, reject) => {
    const storeNames = [STORE_MACHINES, STORE_RECORDS, STORE_AUDIT, STORE_SPARE_PARTS];
    const tx = db.transaction(storeNames, 'readwrite');
    const machineStore = tx.objectStore(STORE_MACHINES);
    const recordStore = tx.objectStore(STORE_RECORDS);
    const auditStore = tx.objectStore(STORE_AUDIT);
    const spareStore = tx.objectStore(STORE_SPARE_PARTS);

    machineStore.clear();
    for (const machine of machines) {
      machineStore.put(machine);
    }

    recordStore.clear();
    for (const record of records) {
      recordStore.put(record);
    }

    auditStore.clear();
    for (const entry of auditLogs) {
      auditStore.put(entry);
    }

    spareStore.clear();
    for (const part of spareParts) {
      spareStore.put(part);
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Erreur transaction atomique IndexedDB'));
    tx.onabort = () => reject(tx.error || new Error('Transaction IndexedDB annulée'));
  });
}

function mirrorToLocalStorage(
  machines: ReadonlyArray<Machine>,
  records: ReadonlyArray<EngineeringRecord>,
  auditLogs: ReadonlyArray<AuditLogEntry>,
  spareParts: ReadonlyArray<SparePartCatalogueItem>
): void {
  try {
    const mJson = JSON.stringify(machines);
    const rJson = JSON.stringify(records);
    const aJson = JSON.stringify(auditLogs.slice(0, 250));
    const sJson = JSON.stringify(spareParts);
    const totalBytes = mJson.length + rJson.length + aJson.length + sJson.length;
    // Avoid blocking the main thread or hitting quota on large datasets; IndexedDB remains authoritative
    if (totalBytes > MAX_LOCALSTORAGE_MIRROR_BYTES) {
      localStorage.setItem(LS_SEEDED_KEY, 'true');
      return;
    }
    localStorage.setItem(LS_MACHINES_KEY, mJson);
    localStorage.setItem(LS_RECORDS_KEY, rJson);
    localStorage.setItem(LS_AUDIT_KEY, aJson);
    localStorage.setItem(LS_SPARE_PARTS_KEY, sJson);
    localStorage.setItem(LS_SEEDED_KEY, 'true');
  } catch {
    // Ignore storage quota errors on mirror when IndexedDB is primary
  }
}

function readLegacySparePartsFromLocalStorage(): SparePartCatalogueItem[] | null {
  try {
    const raw = localStorage.getItem(LS_SPARE_PARTS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const valid = parsed.filter(
      (p): p is SparePartCatalogueItem =>
        Boolean(p && typeof p === 'object' && typeof p.sku === 'string' && p.sku.trim())
    );
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}

function readValidatedLocalStorageFallback(): {
  machines: Machine[];
  records: EngineeringRecord[];
  auditLogs: AuditLogEntry[];
  spareParts: SparePartCatalogueItem[];
} | null {
  try {
    const lsM = localStorage.getItem(LS_MACHINES_KEY);
    const lsR = localStorage.getItem(LS_RECORDS_KEY);
    const lsA = localStorage.getItem(LS_AUDIT_KEY);
    if (!lsM || !lsR) return null;

    const parsedM = JSON.parse(lsM);
    const parsedR = JSON.parse(lsR);
    const parsedA = lsA ? JSON.parse(lsA) : [];
    if (!Array.isArray(parsedM) || !Array.isArray(parsedR)) return null;

    const validMachines = parsedM.filter(
      (m): m is Machine => Boolean(m && typeof m === 'object' && m.id && m.code && m.name)
    );
    const validRecords = parsedR.filter(
      (r): r is EngineeringRecord =>
        Boolean(r && typeof r === 'object' && r.id && r.machineId && r.title)
    );
    const validAudit = Array.isArray(parsedA)
      ? parsedA.filter(
          (a): a is AuditLogEntry => Boolean(a && typeof a === 'object' && a.id && a.summary)
        )
      : [];
    const validSpareParts =
      readLegacySparePartsFromLocalStorage() || [...INITIAL_SPARE_PARTS_CATALOGUE];

    return {
      machines: validMachines,
      records: validRecords,
      auditLogs: validAudit,
      spareParts: validSpareParts,
    };
  } catch {
    return null;
  }
}

/**
 * Ensures default template SKUs added in schema v2.2 are present in existing seeded catalogues.
 */
function ensureSeedTemplateSkusPresent(
  parts: SparePartCatalogueItem[]
): { parts: SparePartCatalogueItem[]; changed: boolean } {
  const existingSkus = new Set(parts.map((p) => p.sku));
  const isSeededCatalogue = existingSkus.has('20-04-0001') || existingSkus.has('10-01-0001');
  if (!isSeededCatalogue) return { parts, changed: false };

  const missingDefaults = INITIAL_SPARE_PARTS_CATALOGUE.filter(
    (seed) =>
      (seed.sku === '20-02-0001' || seed.sku === '30-02-0001') &&
      !existingSkus.has(seed.sku)
  );
  if (missingDefaults.length === 0) return { parts, changed: false };
  return { parts: [...parts, ...missingDefaults], changed: true };
}

/**
 * Requests Android / Chromium Persistent Storage permission so IndexedDB data
 * is protected from automatic OS storage eviction when installed as a PWA.
 */
export async function requestAndInspectPersistentStorage(): Promise<PersistentStorageDiagnostics> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return { persisted: false, supported: false, usageBytes: 0, quotaBytes: 0 };
  }

  let persisted = false;
  try {
    if (typeof navigator.storage.persisted === 'function') {
      persisted = await navigator.storage.persisted();
    }
    if (!persisted && typeof navigator.storage.persist === 'function') {
      persisted = await navigator.storage.persist();
    }
  } catch {
    // Ignore permission prompt restriction errors
  }

  let usageBytes = 0;
  let quotaBytes = 0;
  try {
    if (typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage || 0;
      quotaBytes = est.quota || 0;
    }
  } catch {
    // Ignore estimate failure
  }

  return {
    persisted,
    supported: true,
    usageBytes,
    quotaBytes,
  };
}

const INITIAL_SEED_AUDIT: AuditLogEntry[] = [
  createAuditLogEntry({
    action: 'LOTO_SAFETY_UPDATED',
    targetCode: 'PRM-11',
    summary:
      'Consignation LOTO 380V AC et validation VAT 0.0V sur bâti suite au retrait du piquage sauvage.',
    nowIso: '2026-11-10T11:30:00.000Z',
  }),
  createAuditLogEntry({
    action: 'RECORD_CREATED',
    targetCode: 'GMAO-RPT-2026-001',
    summary:
      'Enregistrement diagnostic court-circuit chargeur 48V (ELV-06) et remplacement fusibles 2x 30A DC + 1x 15A AC.',
    nowIso: '2026-11-11T14:20:00.000Z',
  }),
];

export async function loadLedgerData(): Promise<{
  machines: Machine[];
  records: EngineeringRecord[];
  auditLogs: AuditLogEntry[];
  spareParts: SparePartCatalogueItem[];
  backend: StorageBackendType;
}> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    let [machines, records, auditLogs, spareParts] = await Promise.all([
      readAllFromStore<Machine>(db, STORE_MACHINES),
      readAllFromStore<EngineeringRecord>(db, STORE_RECORDS),
      readAllFromStore<AuditLogEntry>(db, STORE_AUDIT),
      readAllFromStore<SparePartCatalogueItem>(db, STORE_SPARE_PARTS),
    ]);

    const alreadySeeded = localStorage.getItem(LS_SEEDED_KEY) === 'true';
    let needsPersist = false;

    if (machines.length === 0 && records.length === 0 && !alreadySeeded) {
      const fallback = readValidatedLocalStorageFallback();
      if (fallback) {
        machines = fallback.machines;
        records = fallback.records;
        auditLogs = fallback.auditLogs.length > 0 ? fallback.auditLogs : [...INITIAL_SEED_AUDIT];
        spareParts = fallback.spareParts;
      } else {
        machines = [...SEED_MACHINES];
        records = [...SEED_RECORDS];
        auditLogs = [...INITIAL_SEED_AUDIT];
        spareParts = [...INITIAL_SPARE_PARTS_CATALOGUE];
      }
      needsPersist = true;
    } else {
      if (auditLogs.length === 0) {
        auditLogs = [...INITIAL_SEED_AUDIT];
        needsPersist = true;
      }
      if (spareParts.length === 0) {
        // Migrate legacy v2 localStorage spare parts into IndexedDB v3 store
        spareParts =
          readLegacySparePartsFromLocalStorage() || [...INITIAL_SPARE_PARTS_CATALOGUE];
        needsPersist = true;
      }
      const upgradedSpares = ensureSeedTemplateSkusPresent(spareParts);
      if (upgradedSpares.changed) {
        spareParts = upgradedSpares.parts;
        needsPersist = true;
      }

      // Seamless migration for existing v2 sessions to include the October 2026 archive seed record
      const octSeed = SEED_RECORDS.find((r) => r.id === 'r_poi04_oct_prev');
      if (
        octSeed &&
        records.some((r) => r.id === 'r_init_elv06') &&
        !records.some((r) => r.id === 'r_poi04_oct_prev')
      ) {
        records = [...records, octSeed];
        needsPersist = true;
      }
    }

    if (needsPersist) {
      await replaceAllStoresAtomic(db, machines, records, auditLogs, spareParts);
      mirrorToLocalStorage(machines, records, auditLogs, spareParts);
    }

    auditLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    return { machines, records, auditLogs, spareParts, backend: 'IndexedDB' };
  } catch {
    const fallback = readValidatedLocalStorageFallback();
    if (fallback) {
      const upgraded = ensureSeedTemplateSkusPresent(fallback.spareParts);
      return {
        machines: fallback.machines,
        records: fallback.records,
        auditLogs: fallback.auditLogs,
        spareParts: upgraded.parts,
        backend: 'localStorage',
      };
    }

    const alreadySeeded = localStorage.getItem(LS_SEEDED_KEY) === 'true';
    if (!alreadySeeded) {
      mirrorToLocalStorage(
        SEED_MACHINES,
        SEED_RECORDS,
        INITIAL_SEED_AUDIT,
        INITIAL_SPARE_PARTS_CATALOGUE
      );
      return {
        machines: [...SEED_MACHINES],
        records: [...SEED_RECORDS],
        auditLogs: [...INITIAL_SEED_AUDIT],
        spareParts: [...INITIAL_SPARE_PARTS_CATALOGUE],
        backend: 'localStorage',
      };
    }

    return {
      machines: [],
      records: [],
      auditLogs: [],
      spareParts: [...INITIAL_SPARE_PARTS_CATALOGUE],
      backend: 'localStorage',
    };
  } finally {
    db?.close();
  }
}

async function performPersistLedgerData(
  machines: ReadonlyArray<Machine>,
  records: ReadonlyArray<EngineeringRecord>,
  auditLogs: ReadonlyArray<AuditLogEntry>,
  spareParts: ReadonlyArray<SparePartCatalogueItem>
): Promise<StorageBackendType> {
  mirrorToLocalStorage(machines, records, auditLogs, spareParts);
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    await replaceAllStoresAtomic(db, machines, records, auditLogs, spareParts);
    return 'IndexedDB';
  } catch {
    return 'localStorage';
  } finally {
    db?.close();
  }
}

/**
 * Serializes persistence operations so rapid consecutive UI edits always commit in order.
 */
export function persistLedgerData(
  machines: ReadonlyArray<Machine>,
  records: ReadonlyArray<EngineeringRecord>,
  auditLogs: ReadonlyArray<AuditLogEntry> = [],
  spareParts: ReadonlyArray<SparePartCatalogueItem> = INITIAL_SPARE_PARTS_CATALOGUE
): Promise<StorageBackendType> {
  const nextWrite = writeQueue.then(
    () => performPersistLedgerData(machines, records, auditLogs, spareParts),
    () => performPersistLedgerData(machines, records, auditLogs, spareParts)
  );
  writeQueue = nextWrite;
  return nextWrite;
}

