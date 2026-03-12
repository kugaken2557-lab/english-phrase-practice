import type { AppState } from "./state";
import { getCurrentPhrase } from "./state";

function requireElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`UIの初期化に失敗しました。要素が見つかりません: ${selector}`);
  }

  return element;
}

export type UiElements = ReturnType<typeof getUiElements>;

export function getUiElements() {
  return {
    csvFileInput: requireElement<HTMLInputElement>("#csvFile"),
    savedFilesSelect: requireElement<HTMLSelectElement>("#savedFilesSelect"),
    selectedFileLabel: requireElement<HTMLElement>("#selectedFileLabel"),
    deleteFileButton: requireElement<HTMLButtonElement>("#deleteFileButton"),
    apiKeyInput: requireElement<HTMLInputElement>("#apiKey"),
    playbackSpeedInput: requireElement<HTMLInputElement>("#playbackSpeed"),
    playbackSpeedValue: requireElement<HTMLElement>("#playbackSpeedValue"),
    recordIntervalInput: requireElement<HTMLInputElement>("#recordInterval"),
    recordIntervalValue: requireElement<HTMLElement>("#recordIntervalValue"),
    prevButton: requireElement<HTMLButtonElement>("#prevButton"),
    playButton: requireElement<HTMLButtonElement>("#playButton"),
    nextButton: requireElement<HTMLButtonElement>("#nextButton"),
    progressLabel: requireElement<HTMLElement>("#progressLabel"),
    statusMessage: requireElement<HTMLElement>("#statusMessage"),
    errorMessage: requireElement<HTMLElement>("#errorMessage"),
    phraseEmptyState: requireElement<HTMLElement>("#phraseEmptyState"),
    phraseCard: requireElement<HTMLElement>("#phraseCard"),
    englishText: requireElement<HTMLElement>("#englishText"),
    japaneseText: requireElement<HTMLElement>("#japaneseText")
  };
}

function renderSavedFilesSelect(elements: UiElements, state: AppState): void {
  const select = elements.savedFilesSelect;
  select.innerHTML = "";

  const placeholderOption = document.createElement("option");
  placeholderOption.value = "";
  placeholderOption.textContent = state.csvFiles.length === 0 ? "保存済みCSVはありません" : "CSVを選択してください";
  placeholderOption.disabled = state.csvFiles.length > 0;
  select.appendChild(placeholderOption);

  state.csvFiles.forEach((file) => {
    const option = document.createElement("option");
    option.value = file.fileId;
    option.textContent = file.fileName;
    select.appendChild(option);
  });

  select.value = state.settings.selectedFileId ?? "";
  select.disabled = state.csvFiles.length === 0;
}

export function renderState(elements: UiElements, state: AppState): void {
  const currentPhrase = getCurrentPhrase(state);
  const hasPhrases = state.phrases.length > 0 && currentPhrase !== null;
  const selectedFile = state.csvFiles.find((file) => file.fileId === state.settings.selectedFileId) ?? null;

  renderSavedFilesSelect(elements, state);

  elements.selectedFileLabel.textContent = selectedFile
    ? `選択中: ${selectedFile.fileName}`
    : "選択中: なし";
  elements.deleteFileButton.disabled = selectedFile === null;

  elements.playbackSpeedInput.value = state.settings.playbackSpeed.toFixed(1);
  elements.playbackSpeedValue.textContent = `${state.settings.playbackSpeed.toFixed(1)}x`;

  elements.recordIntervalInput.value = String(state.settings.recordIntervalSeconds);
  elements.recordIntervalValue.textContent = `${state.settings.recordIntervalSeconds}秒`;

  elements.progressLabel.textContent = hasPhrases
    ? `${state.currentPhraseIndex + 1} / ${state.phrases.length}`
    : `0 / ${state.phrases.length}`;

  elements.prevButton.disabled = !hasPhrases || state.currentPhraseIndex === 0;
  elements.nextButton.disabled = !hasPhrases || state.currentPhraseIndex >= state.phrases.length - 1;
  elements.playButton.disabled = !hasPhrases;

  if (!hasPhrases) {
    elements.phraseEmptyState.classList.remove("hidden");
    elements.phraseCard.classList.add("hidden");
    elements.englishText.textContent = "";
    elements.japaneseText.textContent = "";
    return;
  }

  elements.phraseEmptyState.classList.add("hidden");
  elements.phraseCard.classList.remove("hidden");
  elements.englishText.textContent = currentPhrase.english;
  elements.japaneseText.textContent = currentPhrase.japanese;
}

export function setStatus(elements: UiElements, message: string): void {
  elements.statusMessage.textContent = message;
}

export function setError(elements: UiElements, message: string): void {
  elements.errorMessage.textContent = message;
}

export function clearMessages(elements: UiElements): void {
  setStatus(elements, "");
  setError(elements, "");
}

