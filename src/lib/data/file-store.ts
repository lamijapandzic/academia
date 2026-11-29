/**
 * Binary file storage for browser workspaces. localStorage can't hold files,
 * so local and demo workspaces keep document files in IndexedDB (one database
 * per workspace). Tests and browsers without IndexedDB use the memory store.
 */
export interface FileStore {
  put(path: string, file: Blob): Promise<void>;
  get(path: string): Promise<Blob | null>;
  delete(path: string): Promise<void>;
  clear(): Promise<void>;
}

export class MemoryFileStore implements FileStore {
  private files = new Map<string, Blob>();
  async put(path: string, file: Blob) {
    this.files.set(path, file);
  }
  async get(path: string) {
    return this.files.get(path) ?? null;
  }
  async delete(path: string) {
    this.files.delete(path);
  }
  async clear() {
    this.files.clear();
  }
}

const STORE = "files";

export class IndexedDbFileStore implements FileStore {
  private db: Promise<IDBDatabase> | null = null;
  constructor(private readonly name: string) {}

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(this.name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB is unavailable"));
    });
    return this.db;
  }

  private async run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error ?? new Error("Storage error"));
      tx.onabort = () => reject(tx.error ?? new Error("Storage quota exceeded"));
    });
  }

  async put(path: string, file: Blob) {
    await this.run("readwrite", (s) => s.put(file, path));
  }
  async get(path: string) {
    const v = await this.run<unknown>("readonly", (s) => s.get(path));
    return v instanceof Blob ? v : null;
  }
  async delete(path: string) {
    await this.run("readwrite", (s) => s.delete(path));
  }
  async clear() {
    await this.run("readwrite", (s) => s.clear());
  }
}

export function defaultFileStore(name: string): FileStore {
  return typeof indexedDB === "undefined" ? new MemoryFileStore() : new IndexedDbFileStore(name);
}
