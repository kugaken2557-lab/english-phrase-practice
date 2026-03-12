export type CsvFile = {
  fileId: string;
  fileName: string;
  createdAt: string;
};

export type Phrase = {
  id: string;
  fileId: string;
  english: string;
  japanese: string;
  sortOrder: number;
};

export type Settings = {
  playbackSpeed: number;
  recordIntervalSeconds: number;
  selectedFileId: string | null;
};

export type Progress = {
  fileId: string;
  currentPhraseIndex: number;
};

export type AppData = {
  csvFiles: CsvFile[];
  phrases: Phrase[];
  settings: Settings;
  progress: Progress | null;
};

export type ParsedPhrase = Pick<Phrase, "english" | "japanese">;
