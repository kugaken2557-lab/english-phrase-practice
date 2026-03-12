import "./styles.css";

import { parsePhraseCsv } from "./csvParser";
import { deleteCsvFile, loadAppData, saveProgress, saveSelectedFileId, saveSettings, saveUploadedCsv } from "./db";
import { applyAppData, clampPhraseIndex, createInitialState, getCurrentPhrase, type AppState } from "./state";
import { TtsPlayer } from "./tts";
import { clearMessages, getUiElements, renderState, setError, setStatus } from "./ui";

const envApiKey = import.meta.env.VITE_GOOGLE_TTS_API_KEY?.trim() ?? "";

async function bootstrap(): Promise<void> {
  const elements = getUiElements();
  const data = await loadAppData();
  const state = createInitialState(data);
  const ttsPlayer = new TtsPlayer();

  const rerender = () => renderState(elements, state);

  const reloadState = async () => {
    const nextData = await loadAppData();
    applyAppData(state, nextData);
    rerender();
  };

  const updateCurrentPhraseIndex = async (nextIndex: number) => {
    const selectedFileId = state.settings.selectedFileId;
    if (!selectedFileId) {
      return;
    }

    state.currentPhraseIndex = clampPhraseIndex(nextIndex, state.phrases.length);
    await saveProgress({
      fileId: selectedFileId,
      currentPhraseIndex: state.currentPhraseIndex
    });
    rerender();
  };

  const updateSettings = async (partial: Partial<AppState["settings"]>) => {
    state.settings = { ...state.settings, ...partial };
    await saveSettings(state.settings);
    ttsPlayer.setPlaybackRate(state.settings.playbackSpeed);
    rerender();
  };

  elements.csvFileInput.addEventListener("change", async () => {
    clearMessages(elements);

    const file = elements.csvFileInput.files?.[0];
    if (!file) {
      return;
    }

    try {
      setStatus(elements, "CSVを読み込んでいます...");
      const parsedPhrases = await parsePhraseCsv(file);
      await saveUploadedCsv(file.name, parsedPhrases);
      await reloadState();
      setStatus(elements, `${file.name} を新規保存し、選択状態にしました。`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "CSV読み込み中に不明なエラーが発生しました。";
      setError(elements, message);
    } finally {
      elements.csvFileInput.value = "";
    }
  });

  elements.savedFilesSelect.addEventListener("change", async () => {
    clearMessages(elements);

    const nextFileId = elements.savedFilesSelect.value || null;

    try {
      await saveSelectedFileId(nextFileId);
      await reloadState();
      if (nextFileId) {
        setStatus(elements, "保存済みCSVを切り替えました。");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "CSV切り替え中に不明なエラーが発生しました。";
      setError(elements, message);
    }
  });

  elements.deleteFileButton.addEventListener("click", async () => {
    clearMessages(elements);

    const selectedFileId = state.settings.selectedFileId;
    const selectedFile = state.csvFiles.find((file) => file.fileId === selectedFileId) ?? null;
    if (!selectedFileId || !selectedFile) {
      return;
    }

    const shouldDelete = window.confirm(`「${selectedFile.fileName}」を削除しますか？\nこのCSVに紐づくフレーズと進捗も削除されます。`);
    if (!shouldDelete) {
      return;
    }

    try {
      await deleteCsvFile(selectedFileId);
      await reloadState();
      setStatus(elements, `${selectedFile.fileName} を削除しました。`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "CSV削除中に不明なエラーが発生しました。";
      setError(elements, message);
    }
  });

  elements.prevButton.addEventListener("click", async () => {
    clearMessages(elements);
    await updateCurrentPhraseIndex(state.currentPhraseIndex - 1);
  });

  elements.nextButton.addEventListener("click", async () => {
    clearMessages(elements);
    await updateCurrentPhraseIndex(state.currentPhraseIndex + 1);
  });

  elements.playbackSpeedInput.addEventListener("input", async () => {
    clearMessages(elements);
    const value = Number(elements.playbackSpeedInput.value);
    await updateSettings({ playbackSpeed: value });
  });

  elements.recordIntervalInput.addEventListener("input", async () => {
    clearMessages(elements);
    const value = Number(elements.recordIntervalInput.value);
    await updateSettings({ recordIntervalSeconds: value });
  });

  elements.playButton.addEventListener("click", async () => {
    clearMessages(elements);

    const currentPhrase = getCurrentPhrase(state);
    if (!currentPhrase) {
      setError(elements, "再生できるフレーズがありません。先にCSVを読み込むか、保存済みCSVを選択してください。");
      return;
    }

    const apiKey = elements.apiKeyInput.value.trim() || envApiKey;
    if (!apiKey) {
      setError(
        elements,
        "Google TTS APIキーが未設定です。.env の VITE_GOOGLE_TTS_API_KEY を設定するか、入力欄にAPIキーを貼り付けてください。"
      );
      return;
    }

    try {
      setStatus(elements, "音声を生成して再生しています...");
      await ttsPlayer.speak({
        apiKey,
        text: currentPhrase.english,
        playbackSpeed: state.settings.playbackSpeed
      });
      setStatus(elements, "再生中です。");
    } catch (error) {
      const message = error instanceof Error ? error.message : "音声再生中に不明なエラーが発生しました。";
      setError(elements, message);
    }
  });

  rerender();
  if (state.settings.selectedFileId) {
    setStatus(elements, "前回選択していたCSVを復元しました。");
  }
}

bootstrap().catch((error) => {
  const message = error instanceof Error ? error.message : "アプリ初期化中にエラーが発生しました。";
  document.body.innerHTML = `<main class="fatal-error"><p>${message}</p></main>`;
});
