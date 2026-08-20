import type { GameState } from './index.js';

export type MatchSnapshot = {
  id: string;
  savedAt: number;
  gameState: GameState;
};

const DB_NAME = 'mtg-tracker-db';
const STORE_NAME = 'active-match';
const HISTORY_STORE = 'match-history';
const FALLBACK_KEY = 'mtg-tracker-persistence';
const FALLBACK_HISTORY_KEY = 'mtg-tracker-history';

const canUseIndexedDb = () => typeof window !== 'undefined' && 'indexedDB' in window;

const readFallbackHistory = (): MatchSnapshot[] => {
  if (typeof window === 'undefined') {
    return [];
  }

  const raw = window.localStorage.getItem(FALLBACK_HISTORY_KEY);
  if (!raw) {
    return [];
  }

  try {
    return JSON.parse(raw) as MatchSnapshot[];
  } catch {
    return [];
  }
};

const writeFallbackHistory = (history: MatchSnapshot[]) => {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(FALLBACK_HISTORY_KEY, JSON.stringify(history));
  }
};

const openDatabase = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }

      if (!database.objectStoreNames.contains(HISTORY_STORE)) {
        const store = database.createObjectStore(HISTORY_STORE, { keyPath: 'id' });
        store.createIndex('savedAt', 'savedAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB database'));
  });

export const saveMatchState = async (gameState: GameState): Promise<void> => {
  if (!canUseIndexedDb()) {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(FALLBACK_KEY, JSON.stringify({ gameState, savedAt: Date.now() }));
    }
    return;
  }

  const database = await openDatabase();
  const tx = database.transaction(STORE_NAME, 'readwrite');
  tx.objectStore(STORE_NAME).put({ key: 'latest', gameState, savedAt: Date.now() });
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save match state'));
  });
};

export const loadMatchState = async (): Promise<GameState | null> => {
  if (!canUseIndexedDb()) {
    if (typeof window === 'undefined') {
      return null;
    }

    const raw = window.localStorage.getItem(FALLBACK_KEY);
    if (!raw) {
      return null;
    }

    try {
      return (JSON.parse(raw) as { gameState?: GameState }).gameState ?? null;
    } catch {
      return null;
    }
  }

  const database = await openDatabase();
  const tx = database.transaction(STORE_NAME, 'readonly');
  const request = tx.objectStore(STORE_NAME).get('latest');

  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve((request.result?.gameState as GameState | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error('Failed to load match state'));
  });
};

export const saveMatchSnapshot = async (gameState: GameState): Promise<MatchSnapshot> => {
  const entry: MatchSnapshot = {
    id: `snapshot-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    savedAt: Date.now(),
    gameState
  };

  if (!canUseIndexedDb()) {
    const history = readFallbackHistory();
    const nextHistory = [entry, ...history].slice(0, 10);
    writeFallbackHistory(nextHistory);
    return entry;
  }

  const database = await openDatabase();
  const tx = database.transaction(HISTORY_STORE, 'readwrite');
  tx.objectStore(HISTORY_STORE).put(entry);

  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save match snapshot'));
  });

  return entry;
};

export const loadMatchHistory = async (): Promise<MatchSnapshot[]> => {
  if (!canUseIndexedDb()) {
    return readFallbackHistory();
  }

  const database = await openDatabase();
  const tx = database.transaction(HISTORY_STORE, 'readonly');
  const request = tx.objectStore(HISTORY_STORE).openCursor();

  const snapshots: MatchSnapshot[] = [];

  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve([...snapshots].sort((left, right) => right.savedAt - left.savedAt));
        return;
      }

      snapshots.push(cursor.value as MatchSnapshot);
      cursor.continue();
    };
    request.onerror = () => reject(request.error ?? new Error('Failed to read match history'));
  });
};

export const undoMatchSnapshot = async (): Promise<GameState | null> => {
  const history = await loadMatchHistory();
  if (history.length < 2) {
    return null;
  }

  const previous = history[1];
  await saveMatchState(previous.gameState);
  return previous.gameState;
};
