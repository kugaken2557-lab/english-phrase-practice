import type { AppData, CsvFile, Phrase, Progress, Settings } from "./types";

export type AppState = {
  csvFiles: CsvFile[];
  phrases: Phrase[];
  currentPhraseIndex: number;
  settings: Settings;
};

export function createInitialState(data: AppData): AppState {
  return {
    csvFiles: data.csvFiles,
    phrases: data.phrases,
    currentPhraseIndex:
      data.progress && data.phrases.length > 0
        ? Math.min(data.progress.currentPhraseIndex, data.phrases.length - 1)
        : 0,
    settings: data.settings
  };
}

export function applyAppData(state: AppState, data: AppData): void {
  state.csvFiles = data.csvFiles;
  state.phrases = data.phrases;
  state.settings = data.settings;
  state.currentPhraseIndex =
    data.progress && data.phrases.length > 0
      ? Math.min(data.progress.currentPhraseIndex, data.phrases.length - 1)
      : 0;
}

export function getCurrentPhrase(state: AppState): Phrase | null {
  if (state.phrases.length === 0) {
    return null;
  }

  return state.phrases[state.currentPhraseIndex] ?? null;
}

export function clampPhraseIndex(nextIndex: number, phraseCount: number): number {
  if (phraseCount === 0) {
    return 0;
  }

  return Math.min(Math.max(nextIndex, 0), phraseCount - 1);
}
