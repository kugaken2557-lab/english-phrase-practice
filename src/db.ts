import type { AppData, CsvFile, ParsedPhrase, Phrase, Progress, Settings } from "./types";

const DB_NAME = "english-phrase-practice-db";
const DB_VERSION = 2;
const CSV_FILE_STORE = "csvFiles";
const PHRASE_STORE = "phrases";
const SETTINGS_STORE = "settings";
const PROGRESS_STORE = "progress";
const PHRASE_FILE_INDEX = "fileId";

const DEFAULT_SETTINGS: Settings = {
  playbackSpeed: 1.0,
  recordIntervalSeconds: 0,
  selectedFileId: null
};

type KeyValueRecord<T> = {
  key: string;
  value: T;
};

type LegacyPhrase = {
  id: number;
  english: string;
  japanese: string;
};

let dbPromise: Promise<IDBDatabase> | null = null;

function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function progressKey(fileId: string): string {
  return `progress:${fileId}`;
}

function sortCsvFiles(files: CsvFile[]): CsvFile[] {
  return [...files].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function resolveSelectedFileId(csvFiles: CsvFile[], selectedFileId: string | null): string | null {
  if (selectedFileId && csvFiles.some((file) => file.fileId === selectedFileId)) {
    return selectedFileId;
  }

  return csvFiles[0]?.fileId ?? null;
}

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(new Error("IndexedDBを開けませんでした。"));

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const transaction = request.transaction;
      if (!transaction) {
        return;
      }

      if (!db.objectStoreNames.contains(PHRASE_STORE)) {
        const phraseStore = db.createObjectStore(PHRASE_STORE, { keyPath: "id" });
        phraseStore.createIndex(PHRASE_FILE_INDEX, "fileId", { unique: false });
      } else {
        const phraseStore = transaction.objectStore(PHRASE_STORE);
        if (!phraseStore.indexNames.contains(PHRASE_FILE_INDEX)) {
          phraseStore.createIndex(PHRASE_FILE_INDEX, "fileId", { unique: false });
        }
      }

      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE, { keyPath: "key" });
      }

      if (!db.objectStoreNames.contains(PROGRESS_STORE)) {
        db.createObjectStore(PROGRESS_STORE, { keyPath: "key" });
      }

      if (!db.objectStoreNames.contains(CSV_FILE_STORE)) {
        db.createObjectStore(CSV_FILE_STORE, { keyPath: "fileId" });
      }

      const oldVersion = (event as IDBVersionChangeEvent).oldVersion;
      if (oldVersion >= 1 && oldVersion < 2) {
        migrateFromVersion1(transaction);
      }
    };

    request.onsuccess = () => resolve(request.result);
  });

  return dbPromise;
}

function migrateFromVersion1(transaction: IDBTransaction): void {
  const phraseStore = transaction.objectStore(PHRASE_STORE);
  const settingsStore = transaction.objectStore(SETTINGS_STORE);
  const progressStore = transaction.objectStore(PROGRESS_STORE);
  const csvFileStore = transaction.objectStore(CSV_FILE_STORE);

  let legacyPhrases: LegacyPhrase[] = [];
  let settingsEntries: Array<KeyValueRecord<number | string | null>> = [];
  let legacyProgressIndex = 0;
  let pending = 3;

  const finishIfReady = () => {
    pending -= 1;
    if (pending > 0) {
      return;
    }

    const needsMigration = legacyPhrases.length > 0 && !("fileId" in legacyPhrases[0]);
    if (!needsMigration) {
      return;
    }

    const fileId = createId("file");
    const createdAt = new Date().toISOString();

    csvFileStore.put({
      fileId,
      fileName: "Imported phrases",
      createdAt
    } satisfies CsvFile);

    phraseStore.clear();
    legacyPhrases.forEach((phrase, index) => {
      phraseStore.put({
        id: `${fileId}:${index + 1}`,
        fileId,
        english: phrase.english,
        japanese: phrase.japanese,
        sortOrder: index
      } satisfies Phrase);
    });

    progressStore.clear();
    progressStore.put({
      key: progressKey(fileId),
      value: Math.max(legacyProgressIndex, 0)
    } satisfies KeyValueRecord<number>);

    const playbackSpeed = settingsEntries.find((entry) => entry.key === "playbackSpeed")?.value;
    const recordIntervalSeconds = settingsEntries.find((entry) => entry.key === "recordIntervalSeconds")?.value;

    settingsStore.put({ key: "playbackSpeed", value: typeof playbackSpeed === "number" ? playbackSpeed : 1.0 });
    settingsStore.put({
      key: "recordIntervalSeconds",
      value: typeof recordIntervalSeconds === "number" ? recordIntervalSeconds : 0
    });
    settingsStore.put({ key: "selectedFileId", value: fileId } satisfies KeyValueRecord<string | null>);
  };

  phraseStore.getAll().onsuccess = (event) => {
    legacyPhrases = (event.target as IDBRequest<LegacyPhrase[]>).result ?? [];
    finishIfReady();
  };

  settingsStore.getAll().onsuccess = (event) => {
    settingsEntries = (event.target as IDBRequest<Array<KeyValueRecord<number | string | null>>>).result ?? [];
    finishIfReady();
  };

  progressStore.get("currentPhraseIndex").onsuccess = (event) => {
    const record = (event.target as IDBRequest<KeyValueRecord<number> | undefined>).result;
    legacyProgressIndex = record?.value ?? 0;
    finishIfReady();
  };
}

function waitForTransaction(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction aborted."));
  });
}

async function getValue<T>(storeName: string, key: string): Promise<T | undefined> {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readonly");
    const request = transaction.objectStore(storeName).get(key);

    request.onsuccess = () => {
      const result = request.result as KeyValueRecord<T> | undefined;
      resolve(result?.value);
    };
    request.onerror = () => reject(request.error ?? new Error("IndexedDB read failed."));
  });
}

async function putValue<T>(storeName: string, key: string, value: T): Promise<void> {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).put({ key, value } satisfies KeyValueRecord<T>);
  await waitForTransaction(transaction);
}

export async function getAllCsvFiles(): Promise<CsvFile[]> {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(CSV_FILE_STORE, "readonly");
    const request = transaction.objectStore(CSV_FILE_STORE).getAll();

    request.onsuccess = () => resolve(sortCsvFiles((request.result as CsvFile[]) ?? []));
    request.onerror = () => reject(request.error ?? new Error("CSVファイル一覧の取得に失敗しました。"));
  });
}

export async function getPhrasesByFileId(fileId: string): Promise<Phrase[]> {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(PHRASE_STORE, "readonly");
    const store = transaction.objectStore(PHRASE_STORE);
    const request = store.index(PHRASE_FILE_INDEX).getAll(fileId);

    request.onsuccess = () => {
      const phrases = ((request.result as Phrase[]) ?? []).sort((a, b) => a.sortOrder - b.sortOrder);
      resolve(phrases);
    };
    request.onerror = () => reject(request.error ?? new Error("フレーズ取得に失敗しました。"));
  });
}

export async function saveUploadedCsv(fileName: string, parsedPhrases: ParsedPhrase[]): Promise<void> {
  const db = await openDatabase();
  const transaction = db.transaction([CSV_FILE_STORE, PHRASE_STORE, PROGRESS_STORE, SETTINGS_STORE], "readwrite");
  const csvFileStore = transaction.objectStore(CSV_FILE_STORE);
  const phraseStore = transaction.objectStore(PHRASE_STORE);
  const progressStore = transaction.objectStore(PROGRESS_STORE);
  const settingsStore = transaction.objectStore(SETTINGS_STORE);

  const fileId = createId("file");
  const createdAt = new Date().toISOString();

  csvFileStore.put({ fileId, fileName, createdAt } satisfies CsvFile);

  parsedPhrases.forEach((phrase, index) => {
    phraseStore.put({
      id: `${fileId}:${index + 1}`,
      fileId,
      english: phrase.english,
      japanese: phrase.japanese,
      sortOrder: index
    } satisfies Phrase);
  });

  progressStore.put({ key: progressKey(fileId), value: 0 } satisfies KeyValueRecord<number>);
  settingsStore.put({ key: "selectedFileId", value: fileId } satisfies KeyValueRecord<string | null>);

  await waitForTransaction(transaction);
}

export async function deleteCsvFile(fileId: string): Promise<void> {
  const db = await openDatabase();

  const [files, phrases, currentSelectedFileId] = await Promise.all([
    getAllCsvFiles(),
    getPhrasesByFileId(fileId),
    getValue<string | null>(SETTINGS_STORE, "selectedFileId")
  ]);

  const remainingFiles = files.filter((file) => file.fileId !== fileId);
  const nextSelectedFileId = remainingFiles[0]?.fileId ?? null;

  const transaction = db.transaction([CSV_FILE_STORE, PHRASE_STORE, PROGRESS_STORE, SETTINGS_STORE], "readwrite");
  const csvFileStore = transaction.objectStore(CSV_FILE_STORE);
  const phraseStore = transaction.objectStore(PHRASE_STORE);
  const progressStore = transaction.objectStore(PROGRESS_STORE);
  const settingsStore = transaction.objectStore(SETTINGS_STORE);

  csvFileStore.delete(fileId);
  phrases.forEach((phrase) => phraseStore.delete(phrase.id));
  progressStore.delete(progressKey(fileId));

  if (currentSelectedFileId === fileId) {
    settingsStore.put({ key: "selectedFileId", value: nextSelectedFileId } satisfies KeyValueRecord<string | null>);
  }

  await waitForTransaction(transaction);
}

export async function getSettings(): Promise<Settings> {
  const [playbackSpeed, recordIntervalSeconds, selectedFileId] = await Promise.all([
    getValue<number>(SETTINGS_STORE, "playbackSpeed"),
    getValue<number>(SETTINGS_STORE, "recordIntervalSeconds"),
    getValue<string | null>(SETTINGS_STORE, "selectedFileId")
  ]);

  return {
    playbackSpeed: playbackSpeed ?? DEFAULT_SETTINGS.playbackSpeed,
    recordIntervalSeconds: recordIntervalSeconds ?? DEFAULT_SETTINGS.recordIntervalSeconds,
    selectedFileId: selectedFileId ?? DEFAULT_SETTINGS.selectedFileId
  };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await Promise.all([
    putValue<number>(SETTINGS_STORE, "playbackSpeed", settings.playbackSpeed),
    putValue<number>(SETTINGS_STORE, "recordIntervalSeconds", settings.recordIntervalSeconds),
    putValue<string | null>(SETTINGS_STORE, "selectedFileId", settings.selectedFileId)
  ]);
}

export async function saveSelectedFileId(selectedFileId: string | null): Promise<void> {
  await putValue<string | null>(SETTINGS_STORE, "selectedFileId", selectedFileId);
}

export async function getProgressForFile(fileId: string): Promise<Progress> {
  const currentPhraseIndex = await getValue<number>(PROGRESS_STORE, progressKey(fileId));

  return {
    fileId,
    currentPhraseIndex: currentPhraseIndex ?? 0
  };
}

export async function saveProgress(progress: Progress): Promise<void> {
  await putValue<number>(PROGRESS_STORE, progressKey(progress.fileId), progress.currentPhraseIndex);
}

export async function loadAppData(): Promise<AppData> {
  const [csvFiles, settings] = await Promise.all([getAllCsvFiles(), getSettings()]);

  const selectedFileId = resolveSelectedFileId(csvFiles, settings.selectedFileId);
  if (selectedFileId !== settings.selectedFileId) {
    await saveSelectedFileId(selectedFileId);
  }

  const nextSettings: Settings = {
    ...settings,
    selectedFileId
  };

  if (!selectedFileId) {
    return {
      csvFiles,
      phrases: [],
      settings: nextSettings,
      progress: null
    };
  }

  const [phrases, progress] = await Promise.all([
    getPhrasesByFileId(selectedFileId),
    getProgressForFile(selectedFileId)
  ]);

  const safeIndex = phrases.length === 0 ? 0 : Math.min(Math.max(progress.currentPhraseIndex, 0), phrases.length - 1);
  if (safeIndex !== progress.currentPhraseIndex) {
    await saveProgress({ fileId: selectedFileId, currentPhraseIndex: safeIndex });
  }

  return {
    csvFiles,
    phrases,
    settings: nextSettings,
    progress: {
      fileId: selectedFileId,
      currentPhraseIndex: safeIndex
    }
  };
}


