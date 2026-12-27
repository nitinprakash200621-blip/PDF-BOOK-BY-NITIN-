import {
  BookmarkItem,
  BookMeta,
  DEFAULT_PREFERENCES,
  PageAnnotation,
  ReaderPreferences,
} from '../types';

const PREFS_KEY = 'foliovoice.prefs.v1';
const BOOKMARKS_KEY = 'foliovoice.bookmarks.v1';
const ANNOTATIONS_KEY = 'foliovoice.annotations.v1';
const SAMPLE_LAST_PAGE_KEY = 'foliovoice.sampleLastPage.v1';

const DB_NAME = 'foliovoice_library_db';
const DB_VERSION = 1;
const STORE_META = 'books_meta';
const STORE_BLOBS = 'books_blobs';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function loadPreferences(): ReaderPreferences {
  const smartDefaultLayout =
    typeof window !== 'undefined' && window.innerWidth < 700
      ? 'single'
      : 'double';
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return {...DEFAULT_PREFERENCES, layoutMode: smartDefaultLayout};
    const parsed = JSON.parse(raw) as Partial<ReaderPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      layoutMode:
        parsed.layoutMode === 'single'
          ? 'single'
          : parsed.layoutMode === 'double'
          ? 'double'
          : smartDefaultLayout,
      rate:
        typeof parsed.rate === 'number' && parsed.rate >= 0.5 && parsed.rate <= 2.5
          ? parsed.rate
          : 1.0,
      pitch:
        typeof parsed.pitch === 'number' && parsed.pitch >= 0.7 && parsed.pitch <= 1.4
          ? parsed.pitch
          : 1.0,
      zoom:
        typeof parsed.zoom === 'number' && parsed.zoom >= 0.5 && parsed.zoom <= 3.0
          ? parsed.zoom
          : 1.0,
      readingMode:
        parsed.readingMode === 'english-hindi' ? 'english-hindi' : 'english',
    };
  } catch {
    return {...DEFAULT_PREFERENCES};
  }
}

export function savePreferences(prefs: ReaderPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSampleLastPage(): number {
  try {
    const raw = localStorage.getItem(SAMPLE_LAST_PAGE_KEY);
    const num = raw ? parseInt(raw, 10) : 1;
    return Number.isFinite(num) && num >= 1 ? num : 1;
  } catch {
    return 1;
  }
}

export function saveSampleLastPage(page: number): void {
  try {
    localStorage.setItem(SAMPLE_LAST_PAGE_KEY, String(page));
  } catch {
    // Ignore
  }
}

export function loadAllBookmarks(): BookmarkItem[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as BookmarkItem[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveAllBookmarks(bookmarks: BookmarkItem[]): void {
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks));
  } catch {
    // Ignore
  }
}

export function loadAllAnnotations(): PageAnnotation[] {
  try {
    const raw = localStorage.getItem(ANNOTATIONS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as PageAnnotation[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveAllAnnotations(annotations: PageAnnotation[]): void {
  try {
    localStorage.setItem(ANNOTATIONS_KEY, JSON.stringify(annotations));
  } catch {
    // Ignore storage quota issues
  }
}

export async function saveBookToLibrary(meta: BookMeta, bytes: ArrayBuffer): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).put(meta);
    tx.objectStore(STORE_BLOBS).put(bytes.slice(0), meta.id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function listLibraryBooks(): Promise<BookMeta[]> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).getAll();
      req.onsuccess = () => {
        db.close();
        const items = (req.result as BookMeta[]) || [];
        items.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
        resolve(items);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}

export async function getBookBlob(bookId: string): Promise<ArrayBuffer | null> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(bookId);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as ArrayBuffer) || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function updateBookProgress(
  bookId: string,
  lastPage: number,
  lastOpenedAt = Date.now(),
): Promise<void> {
  if (bookId === 'sample-quiet-shelf') {
    saveSampleLastPage(lastPage);
    return;
  }
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      const store = tx.objectStore(STORE_META);
      const getReq = store.get(bookId);
      getReq.onsuccess = () => {
        const existing = getReq.result as BookMeta | undefined;
        if (existing) {
          store.put({...existing, lastPage, lastOpenedAt});
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Ignore
  }
}

export async function deleteBookFromLibrary(bookId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).delete(bookId);
    tx.objectStore(STORE_BLOBS).delete(bookId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
