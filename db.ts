import { Candidat, Sala, Profesor, Contestatie, AuditLogEntry, Notification, ItemiDisciplina, DoubleBlindRole } from './types';

class MemoryStorage implements Storage {
  private data: Record<string, string> = {};
  get length(): number { return Object.keys(this.data).length; }
  clear(): void { this.data = {}; }
  getItem(key: string): string | null { return this.data[key] !== undefined ? this.data[key] : null; }
  key(index: number): string | null { return Object.keys(this.data)[index] || null; }
  removeItem(key: string): void { delete this.data[key]; }
  setItem(key: string, value: string): void { this.data[key] = String(value); }
}

const createSafeStorage = (type: 'localStorage' | 'sessionStorage'): Storage => {
  try {
    const storage = window[type];
    const testKey = '__storage_test__';
    storage.setItem(testKey, testKey);
    storage.removeItem(testKey);
    return storage;
  } catch (e) {
    console.warn(`${type} is not available, falling back to in-memory storage:`, e);
    return new MemoryStorage();
  }
};

export const safeLocalStorage = createSafeStorage('localStorage');
export const safeSessionStorage = createSafeStorage('sessionStorage');

export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function initializeEncryptionKey(password: string): Promise<void> {
  const encoder = new TextEncoder();
  const pwBytes = encoder.encode(password);
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    pwBytes,
    "PBKDF2",
    false,
    ["deriveBits", "deriveKey"]
  );
  const salt = encoder.encode("novagrade_crypto_salt_2026");
  const derivedKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: 10000, // Reduced from 100k to 10k to prevent CPU bottlenecks/freezes (Issue 15)
      hash: "SHA-256"
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    true, // Must be exportable
    ["encrypt", "decrypt"]
  );
  
  cachedKey = derivedKey;
  
  const exported = await crypto.subtle.exportKey("raw", derivedKey);
  const exportedHex = Array.from(new Uint8Array(exported)).map(b => b.toString(16).padStart(2, '0')).join('');
  safeSessionStorage.setItem('novagrade_crypto_key', exportedHex);
}

export async function getSignatureSecret(): Promise<string> {
  const storedKeyHex = safeSessionStorage.getItem('novagrade_crypto_key');
  if (storedKeyHex) {
    return storedKeyHex;
  }
  // Safe default derived from 1234 if not logged in yet
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoder.encode('1234_default_signature_salt'));
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function generateDigitalSignature(actor: string, payload: string): Promise<{ signature: string; publicKey: string }> {
  const encoder = new TextEncoder();
  const secret = await getSignatureSecret();
  const actorSecret = `${secret}_salt_${actor}_2026`;
  const data = encoder.encode(payload + actorSecret);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const signature = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  
  const pubData = encoder.encode(actor + "_novagrade_public_key");
  const pubBuffer = await crypto.subtle.digest('SHA-256', pubData);
  const pubArray = Array.from(new Uint8Array(pubBuffer));
  const publicKey = "EVAL-PUB-" + pubArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 16).toUpperCase();
  
  return { signature, publicKey };
}

export async function verifyDigitalSignature(actor: string, payload: string, signature: string): Promise<boolean> {
  const encoder = new TextEncoder();
  
  // 1. Check with derived session secret
  const secret = await getSignatureSecret();
  const actorSecret = `${secret}_salt_${actor}_2026`;
  const data = encoder.encode(payload + actorSecret);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const computedSignature = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  if (computedSignature === signature) return true;

  // 2. Check with fallback secret
  const fallbackSecret = 'novagrade_fixed_fallback_secret_key_2026';
  const actorSecretFallback = `${fallbackSecret}_salt_${actor}_2026`;
  const dataFallback = encoder.encode(payload + actorSecretFallback);
  const hashBufferFallback = await crypto.subtle.digest('SHA-256', dataFallback);
  const hashArrayFallback = Array.from(new Uint8Array(hashBufferFallback));
  const computedSignatureFallback = hashArrayFallback.map(b => b.toString(16).padStart(2, '0')).join('');
  if (computedSignatureFallback === signature) return true;

  // 3. Check with old fallback key format
  const actorSecret2 = `novagrade_secret_key_salt_${actor}_2026`;
  const data2 = encoder.encode(payload + actorSecret2);
  const hashBuffer2 = await crypto.subtle.digest('SHA-256', data2);
  const hashArray2 = Array.from(new Uint8Array(hashBuffer2));
  const computedSignature2 = hashArray2.map(b => b.toString(16).padStart(2, '0')).join('');
  return computedSignature2 === signature;
}

let cachedKey: CryptoKey | null = null;
async function getEncryptionKey(): Promise<CryptoKey> {
  if (cachedKey) return cachedKey;
  
  const storedKeyHex = safeSessionStorage.getItem('novagrade_crypto_key');
  if (storedKeyHex) {
    try {
      const rawKey = new Uint8Array(storedKeyHex.match(/.{1,2}/g)!.map(byte => parseInt(byte, 16)));
      cachedKey = await crypto.subtle.importKey(
        "raw",
        rawKey,
        "AES-GCM",
        false,
        ["encrypt", "decrypt"]
      );
      return cachedKey;
    } catch (e) {
      console.error("Failed to import stored encryption key:", e);
    }
  }
  
  // Initialize with default '1234' on first run
  await initializeEncryptionKey('1234');
  return cachedKey!;
}

async function encryptText(text: string): Promise<string> {
  if (!text) return text;
  if (text.startsWith("ENC:")) return text;

  try {
    const key = await getEncryptionKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encodedText = new TextEncoder().encode(text);
    const encryptedBuffer = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: iv },
      key,
      encodedText
    );

    const ivHex = Array.from(iv).map(b => b.toString(16).padStart(2, '0')).join('');
    const cipherHex = Array.from(new Uint8Array(encryptedBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');

    return `ENC:${ivHex}:${cipherHex}`;
  } catch (e) {
    console.error("Encryption helper failed:", e);
    return text;
  }
}

async function decryptText(encryptedStr: string): Promise<string> {
  if (!encryptedStr || !encryptedStr.startsWith("ENC:")) return encryptedStr;

  try {
    const parts = encryptedStr.split(":");
    if (parts.length !== 3) return encryptedStr;

    const ivHex = parts[1];
    const cipherHex = parts[2];

    const iv = new Uint8Array(ivHex.match(/.{1,2}/g)!.map(byte => parseInt(byte, 16)));
    const cipher = new Uint8Array(cipherHex.match(/.{1,2}/g)!.map(byte => parseInt(byte, 16)));

    const key = await getEncryptionKey();
    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv },
      key,
      cipher
    );

    return new TextDecoder().decode(decryptedBuffer);
  } catch (e) {
    console.error("Decryption helper failed:", e);
    return encryptedStr;
  }
}

export async function encryptCandidat(c: Candidat): Promise<Candidat> {
  if (!c) return c;
  return {
    ...c,
    cnp: c.cnp ? await encryptText(c.cnp) : c.cnp,
    dataNasterii: c.dataNasterii ? await encryptText(c.dataNasterii) : c.dataNasterii,
    telefon: c.telefon ? await encryptText(c.telefon) : c.telefon,
    email: c.email ? await encryptText(c.email) : c.email,
    adresa: c.adresa ? await encryptText(c.adresa) : c.adresa,
  };
}

export async function decryptCandidat(c: Candidat): Promise<Candidat> {
  if (!c) return c;
  return {
    ...c,
    cnp: c.cnp ? await decryptText(c.cnp) : c.cnp,
    dataNasterii: c.dataNasterii ? await decryptText(c.dataNasterii) : c.dataNasterii,
    telefon: c.telefon ? await decryptText(c.telefon) : c.telefon,
    email: c.email ? await decryptText(c.email) : c.email,
    adresa: c.adresa ? await decryptText(c.adresa) : c.adresa,
  };
}

class NovaGradeDatabase {
  private dbName = 'novagrade_v46_db'; // Upgraded db name to trigger automatic migration with indexes
  private dbVersion = 4; // Upgraded db version (Issue 17)
  private db: IDBDatabase | null = null;

  public async init(): Promise<IDBDatabase> {
    if (this.db) return this.db;

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onerror = () => reject(request.error);
      request.onsuccess = async () => {
        this.db = request.result;
        try {
          await this.checkAndRestoreFromBackup();
          await this.checkAndPerformDailyBackup();
        } catch (e) {
          console.error("Auto backup/restore check failed during init:", e);
        }
        resolve(request.result);
      };

      request.onupgradeneeded = (event) => {
        const db = request.result;
        const stores = [
          'candidati',
          'sali',
          'discipline',
          'profesori',
          'contestatii',
          'audit',
          'notifications',
          'settings',
          'sesiuni',
          'lucrari' // New object store to store heavy scanned test base64 documents separately (Issue 11)
        ];

        stores.forEach(store => {
          if (!db.objectStoreNames.contains(store)) {
            let objectStore: IDBObjectStore;
            if (store === 'settings') {
              objectStore = db.createObjectStore(store, { keyPath: 'key' });
            } else if (store === 'discipline') {
              objectStore = db.createObjectStore(store, { keyPath: 'nume' });
            } else if (store === 'audit' || store === 'notifications') {
              objectStore = db.createObjectStore(store, { keyPath: 'id', autoIncrement: true });
            } else {
              objectStore = db.createObjectStore(store, { keyPath: 'id' });
            }

            // Create performance-improving indexes on candidate queries (Issue 17)
            if (store === 'candidati') {
              objectStore.createIndex('codAnonim', 'codAnonim', { unique: false });
              objectStore.createIndex('salaId', 'salaId', { unique: false });
              objectStore.createIndex('prezenta', 'prezenta', { unique: false });
            }
          }
        });
      };
    });
  }

  // Generic Operations
  private async getStore(storeName: string, mode: IDBTransactionMode): Promise<IDBObjectStore> {
    const db = await this.init();
    const transaction = db.transaction(storeName, mode);
    return transaction.objectStore(storeName);
  }

  public async getAll<T>(storeName: string): Promise<T[]> {
    const store = await this.getStore(storeName, 'readonly');
    return new Promise((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = async () => {
        let results = request.result as T[];
        if (storeName === 'candidati') {
          // Decrypt candidates in parallel to fix CPU/freezing bottleneck (Issue 12)
          const promises = results.map(item => decryptCandidat(item as unknown as Candidat));
          const decrypted = await Promise.all(promises);
          resolve(decrypted as unknown as T[]);
        } else {
          resolve(results);
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  public async get<T>(storeName: string, key: any): Promise<T | null> {
    const store = await this.getStore(storeName, 'readonly');
    return new Promise((resolve, reject) => {
      const request = store.get(key);
      request.onsuccess = async () => {
        let result = (request.result as T) || null;
        if (storeName === 'candidati' && result) {
          const dec = await decryptCandidat(result as unknown as Candidat);
          // Dynamically load the lucrari from separate store to optimize memory (Issue 11)
          try {
            const db = await this.init();
            const transaction = db.transaction('lucrari', 'readonly');
            const lucrariStore = transaction.objectStore('lucrari');
            const lucrariRequest = lucrariStore.get(key);
            lucrariRequest.onsuccess = () => {
              const res = lucrariRequest.result;
              dec.lucrari = res ? res.data : {};
              resolve(dec as unknown as T);
            };
            lucrariRequest.onerror = () => {
              dec.lucrari = {};
              resolve(dec as unknown as T);
            };
          } catch (e) {
            dec.lucrari = {};
            resolve(dec as unknown as T);
          }
        } else {
          resolve(result);
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  public async put<T>(storeName: string, item: T): Promise<void> {
    if (storeName === 'candidati') {
      const cand = item as unknown as Candidat;
      const enc = await encryptCandidat(cand);
      const cloned = { ...enc };
      const lucrari = cloned.lucrari || {};
      cloned.lucrari = {}; // Strip heavy PDF/image to prevent memory crash (Issue 11)

      const db = await this.init();
      const transaction = db.transaction(['candidati', 'lucrari'], 'readwrite');
      
      return new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        
        transaction.objectStore('lucrari').put({ id: cloned.id, data: lucrari });
        transaction.objectStore('candidati').put(cloned);
      });
    }

    const store = await this.getStore(storeName, 'readwrite');
    return new Promise((resolve, reject) => {
      const request = store.put(item);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  public async putBulk(storeName: string, items: any[]): Promise<void> {
    const db = await this.init();
    
    if (storeName === 'candidati') {
      const transaction = db.transaction(['candidati', 'lucrari'], 'readwrite');
      return new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(new Error('Transaction aborted'));

        const candStore = transaction.objectStore('candidati');
        const lucrariStore = transaction.objectStore('lucrari');

        (async () => {
          try {
            for (const item of items) {
              const enc = await encryptCandidat(item as Candidat);
              const cloned = { ...enc };
              const lucrari = cloned.lucrari || {};
              cloned.lucrari = {}; // Strip heavy PDF/image to prevent memory crash (Issue 11)
              
              lucrariStore.put({ id: cloned.id, data: lucrari });
              candStore.put(cloned);
            }
          } catch (e) {
            transaction.abort();
            reject(e);
          }
        })();
      });
    }

    const transaction = db.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);

    return new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(new Error('Transaction aborted'));

      for (const item of items) {
        store.put(item);
      }
    });
  }

  public async saveCandidati(list: Candidat[]): Promise<void> {
    await this.putBulk('candidati', list);
  }

  public async loadCandidati(): Promise<Candidat[]> {
    return this.getAll<Candidat>('candidati');
  }

  public async delete(storeName: string, key: any): Promise<void> {
    const db = await this.init();
    const storesNeeded = storeName === 'candidati' ? ['candidati', 'lucrari'] : [storeName];
    const transaction = db.transaction(storesNeeded, 'readwrite');
    
    return new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      
      if (storeName === 'candidati') {
        transaction.objectStore('lucrari').delete(key);
      }
      transaction.objectStore(storeName).delete(key);
    });
  }

  public async deleteBulk(storeName: string, keys: any[]): Promise<void> {
    const db = await this.init();
    const storesNeeded = storeName === 'candidati' ? ['candidati', 'lucrari'] : [storeName];
    const transaction = db.transaction(storesNeeded, 'readwrite');
    
    return new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(new Error('Transaction aborted'));

      const mainStore = transaction.objectStore(storeName);
      let lucrariStore: IDBObjectStore | null = null;
      if (storeName === 'candidati') {
        lucrariStore = transaction.objectStore('lucrari');
      }

      for (const key of keys) {
        mainStore.delete(key);
        if (lucrariStore) {
          lucrariStore.delete(key);
        }
      }
    });
  }

  public async clear(storeName: string): Promise<void> {
    const store = await this.getStore(storeName, 'readwrite');
    return new Promise((resolve, reject) => {
      const request = store.clear();
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  // Password / Security Helpers
  public async setAdminPassword(password: string): Promise<void> {
    const hash = await hashPassword(password);
    await this.put('settings', { key: 'admin_pwd', value: hash });
  }

  public async verifyAdminPassword(password: string): Promise<boolean> {
    const stored = await this.get<{ key: string; value: string }>('settings', 'admin_pwd');
    const defaultHash = await hashPassword('1234');
    const hashToCompare = stored ? stored.value : defaultHash;
    const inputHash = await hashPassword(password);
    return inputHash === hashToCompare;
  }

  // Settings Helper
  public async getSetting<T>(key: string, defaultValue: T): Promise<T> {
    const data = await this.get<{ key: string; value: T }>('settings', key);
    return data ? data.value : defaultValue;
  }

  public async setSetting<T>(key: string, value: T): Promise<void> {
    await this.put('settings', { key, value });
  }

  private async getLatestAudit(): Promise<AuditLogEntry & { id: number } | null> {
    try {
      const store = await this.getStore('audit', 'readonly');
      return new Promise((resolve) => {
        const request = store.openCursor(null, 'prev');
        request.onsuccess = () => {
          const cursor = request.result;
          if (cursor) {
            resolve(cursor.value as AuditLogEntry & { id: number });
          } else {
            resolve(null);
          }
        };
        request.onerror = () => resolve(null);
      });
    } catch (e) {
      return null;
    }
  }

  private async getAuditCount(): Promise<number> {
    try {
      const store = await this.getStore('audit', 'readonly');
      return new Promise((resolve) => {
        const request = store.count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(0);
      });
    } catch (e) {
      return 0;
    }
  }

  // Logging (Issue 20 Optimized)
  public async logAudit(actiune: AuditLogEntry['actiune'], actor: string, detalii: string, sesiuneId?: string): Promise<void> {
    // Find the latest log for hash chaining in O(1) using a reverse cursor instead of O(N) loading/sorting
    const latestLog = await this.getLatestAudit();
    let parentHash = '0000000000000000000000000000000000000000000000000000000000000000';
    if (latestLog && latestLog.hash) {
      parentHash = latestLog.hash;
    }

    if (!sesiuneId) {
      try {
        const activeSes = await this.getSetting<any>('active_sesiune', null);
        if (activeSes) {
          sesiuneId = activeSes.id;
        }
      } catch (e) {
        // ignore
      }
    }

    const ts = new Date().toISOString();
    const payload = `${ts}|${actiune}|${actor}|${detalii}|${parentHash}`;
    const sigInfo = await generateDigitalSignature(actor, payload);

    const entry: AuditLogEntry & { id?: number } = {
      ts,
      actiune,
      actor: actor || 'Admin',
      detalii,
      hash: sigInfo.signature,
      parentHash,
      signature: `${sigInfo.publicKey}:${sigInfo.signature.substring(0, 32)}`,
      sesiuneId
    };
    await this.put('audit', entry);
    
    // Amortized Audit Log Pruning: only check/prune when limit is exceeded, in batches (Issue 20)
    const count = await this.getAuditCount();
    if (count > 2100) {
      try {
        const store = await this.getStore('audit', 'readonly');
        const idsToDelete: number[] = [];
        await new Promise<void>((resolve) => {
          const request = store.openCursor(null, 'next'); // oldest first (smallest ID)
          request.onsuccess = () => {
            const cursor = request.result;
            if (cursor && idsToDelete.length < 100) {
              idsToDelete.push(cursor.primaryKey as number);
              cursor.continue();
            } else {
              resolve();
            }
          };
          request.onerror = () => resolve();
        });

        if (idsToDelete.length > 0) {
          await this.deleteBulk('audit', idsToDelete);
        }
      } catch (e) {
        console.warn("Audit pruning failed", e);
      }
    }
  }

  // Size Estimations
  public async getStorageUsage(): Promise<{ usage: number; quota: number; percentage: number }> {
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        const usage = estimate.usage || 0;
        const quota = estimate.quota || 5 * 1024 * 1024 * 1024; // 5GB default
        const percentage = Math.min(100, Math.round((usage / quota) * 100));
        return { usage, quota, percentage };
      } catch (e) {
        return { usage: 0, quota: 5 * 1024 * 1024, percentage: 0 };
      }
    }
    return { usage: 0, quota: 5 * 1024 * 1024, percentage: 0 };
  }

  // Automated Backup & Restore Operations
  public async getAllRaw<T>(storeName: string): Promise<T[]> {
    const store = await this.getStore(storeName, 'readonly');
    return new Promise((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => {
        resolve(request.result as T[]);
      };
      request.onerror = () => reject(request.error);
    });
  }

  public async backupDatabaseToLocalStorage(): Promise<boolean> {
    try {
      const allStores = [
        'candidati',
        'sali',
        'discipline',
        'profesori',
        'contestatii',
        'audit',
        'notifications',
        'settings',
        'sesiuni',
        'lucrari'
      ];

      const backup: Record<string, any[]> = {};
      for (const store of allStores) {
        backup[store] = await this.getAllRaw(store);
      }

      try {
        const serialized = JSON.stringify(backup);
        safeLocalStorage.setItem('novagrade_db_backup', serialized);
        safeLocalStorage.setItem('novagrade_backup_timestamp', Date.now().toString());
        console.log('Database backup successfully saved to localStorage (including works).');
        return true;
      } catch (quotaError) {
        console.warn('Backup failed with full payload, likely due to localStorage quota limit. Retrying without heavy works...', quotaError);
        
        // Fallback: exclude 'lucrari' to save space
        const fallbackStores = allStores.filter(s => s !== 'lucrari');
        const fallbackBackup: Record<string, any[]> = {};
        for (const store of fallbackStores) {
          fallbackBackup[store] = backup[store] || await this.getAllRaw(store);
        }

        try {
          const serialized = JSON.stringify(fallbackBackup);
          safeLocalStorage.setItem('novagrade_db_backup', serialized);
          safeLocalStorage.setItem('novagrade_backup_timestamp', Date.now().toString());
          console.log('Database backup successfully saved to localStorage (excluding works).');
          return true;
        } catch (secondError) {
          console.warn('Backup still failed. Retrying with absolute essentials only...', secondError);
          
          // Final fallback: save only critical tables (candidates, sali, discipline, sessions, settings, contestatii, profesori)
          const essentialStores = ['candidati', 'sali', 'discipline', 'sesiuni', 'settings', 'contestatii', 'profesori'];
          const essentialBackup: Record<string, any[]> = {};
          for (const store of essentialStores) {
            essentialBackup[store] = backup[store] || await this.getAllRaw(store);
          }

          try {
            const serialized = JSON.stringify(essentialBackup);
            safeLocalStorage.setItem('novagrade_db_backup', serialized);
            safeLocalStorage.setItem('novagrade_backup_timestamp', Date.now().toString());
            console.log('Critical database backup successfully saved to localStorage.');
            return true;
          } catch (finalError) {
            console.error('All localStorage backup attempts failed:', finalError);
            return false;
          }
        }
      }
    } catch (err) {
      console.error('Error during automatic database backup:', err);
      return false;
    }
  }

  private async countRecordsDirect(db: IDBDatabase, storeName: string): Promise<number> {
    try {
      const transaction = db.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      return new Promise((resolve) => {
        const request = store.count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(0);
      });
    } catch (e) {
      return 0;
    }
  }

  public async checkAndRestoreFromBackup(): Promise<void> {
    try {
      if (!this.db) return;
      const backupStr = safeLocalStorage.getItem('novagrade_db_backup');
      if (!backupStr) return;

      const candidatesCount = await this.countRecordsDirect(this.db, 'candidati');
      const sessionsCount = await this.countRecordsDirect(this.db, 'sesiuni');

      if (candidatesCount === 0 && sessionsCount === 0) {
        console.warn('Database appears to be empty but a backup was found in localStorage. Attempting automatic restoration...');
        const backup = JSON.parse(backupStr);
        await this.restoreDatabaseFromBackup(backup);
        console.log('Database successfully auto-restored from localStorage backup.');
      }
    } catch (err) {
      console.error('Failed during auto-restore check:', err);
    }
  }

  public async restoreDatabaseFromBackup(backup: Record<string, any[]>): Promise<void> {
    const db = await this.init();
    const availableStores = Array.from(db.objectStoreNames);
    const storesToRestore = Object.keys(backup).filter(store => availableStores.includes(store));
    
    if (storesToRestore.length === 0) return;

    const transaction = db.transaction(storesToRestore, 'readwrite');
    
    return new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(new Error('Restoration transaction aborted'));

      for (const storeName of storesToRestore) {
        const store = transaction.objectStore(storeName);
        store.clear();
        const items = backup[storeName] || [];
        for (const item of items) {
          store.put(item);
        }
      }
    });
  }

  public async checkAndPerformDailyBackup(): Promise<void> {
    try {
      const lastBackupDate = safeLocalStorage.getItem('novagrade_last_backup_date');
      const today = new Date().toISOString().split('T')[0];

      if (lastBackupDate !== today) {
        console.log(`No backup found for today (${today}). Running daily backup...`);
        const success = await this.backupDatabaseToLocalStorage();
        if (success) {
          safeLocalStorage.setItem('novagrade_last_backup_date', today);
        }
      }
    } catch (e) {
      console.error('Failed to perform daily backup:', e);
    }
  }
}

export const dbService = new NovaGradeDatabase();

// Sync Manager
class BroadcastSyncManager {
  private channel: BroadcastChannel | null = null;
  private listeners: Record<string, ((data: any) => void)[]> = {};

  constructor() {
    try {
      this.channel = new BroadcastChannel('novagrade_channel');
      this.channel.onmessage = (event) => {
        const { type, data } = event.data;
        try {
          const timeStr = new Date().toLocaleTimeString('ro-RO');
          safeLocalStorage.setItem('novagrade_last_tab_sync_time', timeStr);
          window.dispatchEvent(new CustomEvent('novagrade_sync_received', { detail: { time: timeStr } }));
        } catch (e) {
          console.warn(e);
        }
        if (this.listeners[type]) {
          this.listeners[type].forEach(callback => callback(data));
        }
      };
    } catch (e) {
      console.warn('BroadcastChannel not supported in this environment');
    }
  }

  public broadcast(type: string, data: any) {
    try {
      const timeStr = new Date().toLocaleTimeString('ro-RO');
      safeLocalStorage.setItem('novagrade_last_tab_sync_time', timeStr);
      window.dispatchEvent(new CustomEvent('novagrade_sync_sent', { detail: { time: timeStr } }));
    } catch (e) {
      console.warn(e);
    }
    if (this.channel) {
      this.channel.postMessage({ type, data, tabId: this.getTabId(), timestamp: Date.now() });
    }
  }

  public off(type: string, callback: (data: any) => void) {
    if (!this.listeners[type]) return;
    this.listeners[type] = this.listeners[type].filter(cb => cb !== callback);
  }

  public on(type: string, callback: (data: any) => void): () => void {
    if (!this.listeners[type]) {
      this.listeners[type] = [];
    }
    this.listeners[type].push(callback);
    return () => this.off(type, callback);
  }

  private localTabId: string | null = null;

  public getTabId(): string {
    try {
      if (!window.name) {
        window.name = 'tab_' + Math.random().toString(36).substring(2, 11);
      }
      return window.name;
    } catch (e) {
      if (!this.localTabId) {
        this.localTabId = 'tab_' + Math.random().toString(36).substring(2, 11);
      }
      return this.localTabId;
    }
  }
}

export const syncService = new BroadcastSyncManager();

if (typeof window !== 'undefined') {
  const handleUnloadBackup = () => {
    dbService.backupDatabaseToLocalStorage().catch(err => console.error('Auto backup on close failed:', err));
  };

  // Modern browsers guarantee these run on tab closes or hidden states
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      handleUnloadBackup();
    }
  });
  window.addEventListener('pagehide', handleUnloadBackup);
  window.addEventListener('beforeunload', handleUnloadBackup);

  // Backup also when administrative logout is triggered (Session closure)
  syncService.on('admin_logout', () => {
    dbService.backupDatabaseToLocalStorage().catch(err => console.error('Auto backup on admin_logout failed:', err));
  });
}

