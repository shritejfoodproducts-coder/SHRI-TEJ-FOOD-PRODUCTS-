import {
  Order,
  BagStockItem,
  ProductMaster,
  RawMaterialStock,
  Customer,
  ProductionBatch,
  ExpenseRecord,
  UserProfile,
  CompanySettings,
} from '../types/erp';
import type { ErpMutationAction } from '../../shared/erpSyncTypes';

export interface AppDatabaseState {
  version: string;
  timestamp: string;
  settings: CompanySettings;
  products: ProductMaster[];
  rawStock: RawMaterialStock;
  bagStock: BagStockItem[];
  customers: Customer[];
  orders: Order[];
  production: ProductionBatch[];
  expenses: ExpenseRecord[];
  staff: UserProfile[];
}

export interface LocalDataMeta {
  hasUserData: boolean;
  lastUserMutationAt?: string;
  lastResetAt?: string;
  appVersion: string;
}

export interface PendingCloudMutationEntry {
  id: string;
  timestamp: string;
  action: ErpMutationAction;
}

const STORAGE_KEY = 'tej_food_products_erp_db_v1';
const STORAGE_META_KEY = 'tej_food_products_erp_meta_v1';
const PENDING_MUTATIONS_KEY = 'tej_erp_pending_cloud_mutations_v1';
const IDB_NAME = 'tej_food_erp_backup_db';
const IDB_STORE = 'snapshots';
const IDB_KEY = 'latest';

export function getLocalDataMeta(): LocalDataMeta {
  try {
    const raw = localStorage.getItem(STORAGE_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalDataMeta>;
      return {
        hasUserData: Boolean(parsed.hasUserData),
        lastUserMutationAt: parsed.lastUserMutationAt,
        lastResetAt: parsed.lastResetAt,
        appVersion: parsed.appVersion || '2.6.0',
      };
    }
  } catch {
    // ignore
  }
  return { hasUserData: false, appVersion: '2.6.0' };
}

export function markLocalUserMutation(): void {
  try {
    const prev = getLocalDataMeta();
    const next: LocalDataMeta = {
      ...prev,
      hasUserData: true,
      lastUserMutationAt: new Date().toISOString(),
      appVersion: '2.6.0',
    };
    localStorage.setItem(STORAGE_META_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function markLocalFactoryReset(): void {
  try {
    const next: LocalDataMeta = {
      hasUserData: false,
      lastResetAt: new Date().toISOString(),
      appVersion: '2.6.0',
    };
    localStorage.setItem(STORAGE_META_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function saveStateToStorage(state: AppDatabaseState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to save state to localStorage:', err);
  }
}

export function loadStateFromStorage(): AppDatabaseState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to parse state from localStorage:', err);
    return null;
  }
}

function openSnapshotIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveStateToIndexedDb(
  state: AppDatabaseState,
  meta?: LocalDataMeta
): Promise<void> {
  const db = await openSnapshotIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(
        {
          state,
          meta: meta || getLocalDataMeta(),
          savedAt: new Date().toISOString(),
        },
        IDB_KEY
      );
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadStateFromIndexedDb(): Promise<{
  state: AppDatabaseState;
  meta?: LocalDataMeta;
} | null> {
  const db = await openSnapshotIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result as
          | { state?: AppDatabaseState; meta?: LocalDataMeta }
          | undefined;
        db.close();
        if (val && val.state && typeof val.state === 'object') {
          resolve({ state: val.state, meta: val.meta });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export function loadPendingCloudMutations(): PendingCloudMutationEntry[] {
  try {
    const raw = localStorage.getItem(PENDING_MUTATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueuePendingCloudMutation(
  id: string,
  timestamp: string,
  action: ErpMutationAction
): void {
  try {
    const list = loadPendingCloudMutations();
    if (list.some((item) => item.id === id)) return;
    const next = [...list, { id, timestamp, action }].slice(-250);
    localStorage.setItem(PENDING_MUTATIONS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function replacePendingCloudMutations(entries: PendingCloudMutationEntry[]): void {
  try {
    if (entries.length === 0) {
      localStorage.removeItem(PENDING_MUTATIONS_KEY);
    } else {
      localStorage.setItem(PENDING_MUTATIONS_KEY, JSON.stringify(entries.slice(-250)));
    }
  } catch {
    // ignore
  }
}

export function clearPendingCloudMutations(): void {
  try {
    localStorage.removeItem(PENDING_MUTATIONS_KEY);
  } catch {
    // ignore
  }
}

export function exportDatabaseBackup(state: AppDatabaseState): void {
  const dataStr =
    'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(state, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', dataStr);
  const dateStr = new Date().toISOString().slice(0, 10);
  downloadAnchor.setAttribute('download', `TEJ_FOOD_ERP_Cloud_Backup_${dateStr}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

export function importDatabaseBackup(file: File): Promise<AppDatabaseState> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (!parsed.products || !parsed.rawStock || !parsed.orders) {
          throw new Error('अमान्य बैकअप फ़ाइल प्रारूप (Invalid backup file format)');
        }
        resolve(parsed);
      } catch (e) {
        reject(e);
      }
    };
    reader.onerror = () =>
      reject(new Error('फ़ाइल पढ़ने में त्रुटि हुई (Failed to read file)'));
    reader.readAsText(file);
  });
}

