import type { MemorizationSet, PracticeSession, StoredImage } from '../types/anatomy';

const DB_NAME = 'anatomatch_db';
const DB_VERSION = 1;

const STORE_SETS = 'sets';
const STORE_IMAGES = 'images';
const STORE_SESSIONS = 'sessions';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak didukung oleh browser ini.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_SETS)) {
        const setsStore = db.createObjectStore(STORE_SETS, { keyPath: 'id' });
        setsStore.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_IMAGES)) {
        db.createObjectStore(STORE_IMAGES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        const sessionsStore = db.createObjectStore(STORE_SESSIONS, { keyPath: 'id' });
        sessionsStore.createIndex('setId', 'setId', { unique: false });
        sessionsStore.createIndex('startedAt', 'startedAt', { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Gagal membuka IndexedDB.'));
    };
  });

  return dbPromise;
}

function runTransaction<T>(
  storeNames: string | string[],
  mode: IDBTransactionMode,
  executor: (tx: IDBTransaction) => IDBRequest<T> | Promise<T>,
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeNames, mode);
        let resultValue: T;
        let hasResult = false;

        tx.oncomplete = () => {
          resolve(hasResult ? resultValue : (undefined as T));
        };
        tx.onerror = () => reject(tx.error ?? new Error('Transaksi IndexedDB gagal.'));
        tx.onabort = () => reject(tx.error ?? new Error('Transaksi IndexedDB dibatalkan.'));

        try {
          const maybeReq = executor(tx);
          if (maybeReq instanceof Promise) {
            maybeReq.then(
              (val) => {
                resultValue = val;
                hasResult = true;
              },
              (err) => reject(err),
            );
          } else {
            maybeReq.onsuccess = () => {
              resultValue = maybeReq.result;
              hasResult = true;
            };
          }
        } catch (err) {
          reject(err);
        }
      }),
  );
}

export async function getAllSets(): Promise<MemorizationSet[]> {
  const sets = await runTransaction<MemorizationSet[]>(STORE_SETS, 'readonly', (tx) =>
    tx.objectStore(STORE_SETS).getAll(),
  );
  return [...sets].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getSetById(id: string): Promise<MemorizationSet | undefined> {
  return runTransaction<MemorizationSet | undefined>(STORE_SETS, 'readonly', (tx) =>
    tx.objectStore(STORE_SETS).get(id),
  );
}

export async function saveSet(set: MemorizationSet): Promise<void> {
  await runTransaction(STORE_SETS, 'readwrite', (tx) => tx.objectStore(STORE_SETS).put(set));
}

export async function saveSetWithImage(set: MemorizationSet, image: StoredImage): Promise<void> {
  await runTransaction([STORE_SETS, STORE_IMAGES], 'readwrite', (tx) => {
    tx.objectStore(STORE_IMAGES).put(image);
    return tx.objectStore(STORE_SETS).put(set);
  });
}

export async function deleteSetCascade(setId: string): Promise<void> {
  const existing = await getSetById(setId);
  const sessions = await getSessionsBySet(setId);

  await runTransaction([STORE_SETS, STORE_IMAGES, STORE_SESSIONS], 'readwrite', (tx) => {
    if (existing?.imageId) {
      tx.objectStore(STORE_IMAGES).delete(existing.imageId);
    }
    if (existing?.additionalImageIds) {
      for (const extraId of existing.additionalImageIds) {
        tx.objectStore(STORE_IMAGES).delete(extraId);
      }
    }
    const sessionsStore = tx.objectStore(STORE_SESSIONS);
    for (const session of sessions) {
      sessionsStore.delete(session.id);
    }
    return tx.objectStore(STORE_SETS).delete(setId);
  });
}

export async function saveImage(image: StoredImage): Promise<void> {
  await runTransaction(STORE_IMAGES, 'readwrite', (tx) => tx.objectStore(STORE_IMAGES).put(image));
}

export async function getImageById(id: string): Promise<StoredImage | undefined> {
  return runTransaction<StoredImage | undefined>(STORE_IMAGES, 'readonly', (tx) =>
    tx.objectStore(STORE_IMAGES).get(id),
  );
}

export async function deleteImageById(id: string): Promise<void> {
  await runTransaction(STORE_IMAGES, 'readwrite', (tx) => tx.objectStore(STORE_IMAGES).delete(id));
}

export async function getAllImages(): Promise<StoredImage[]> {
  return runTransaction<StoredImage[]>(STORE_IMAGES, 'readonly', (tx) =>
    tx.objectStore(STORE_IMAGES).getAll(),
  );
}

export async function saveSession(session: PracticeSession): Promise<void> {
  await runTransaction(STORE_SESSIONS, 'readwrite', (tx) =>
    tx.objectStore(STORE_SESSIONS).put(session),
  );
}

export async function getSessionsBySet(setId: string): Promise<PracticeSession[]> {
  return openDatabase().then(
    (db) =>
      new Promise<PracticeSession[]>((resolve, reject) => {
        const tx = db.transaction(STORE_SESSIONS, 'readonly');
        const index = tx.objectStore(STORE_SESSIONS).index('setId');
        const req = index.getAll(setId);
        req.onsuccess = () => {
          const items = (req.result as PracticeSession[]).sort((a, b) =>
            b.startedAt.localeCompare(a.startedAt),
          );
          resolve(items);
        };
        req.onerror = () => reject(req.error ?? new Error('Gagal memuat riwayat latihan.'));
      }),
  );
}
