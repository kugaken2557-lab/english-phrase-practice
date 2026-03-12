type SynthesizeOptions = {
  apiKey: string;
  text: string;
  playbackSpeed: number;
};

type GoogleTtsResponse = {
  audioContent?: string;
};

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Blob([bytes], { type: mimeType });
}

export class TtsPlayer {
  private currentAudio: HTMLAudioElement | null = null;

  private currentObjectUrl: string | null = null;

  setPlaybackRate(playbackRate: number): void {
    if (this.currentAudio) {
      this.currentAudio.playbackRate = playbackRate;
    }
  }

  stop(): void {
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }

    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
  }

  async speak(options: SynthesizeOptions): Promise<void> {
    this.stop();

    const response = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${options.apiKey}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        input: {
          text: options.text
        },
        voice: {
          languageCode: "en-US",
          name: "en-US-Neural2-F"
        },
        audioConfig: {
          audioEncoding: "MP3",
          speakingRate: options.playbackSpeed
        }
      })
    });

    if (!response.ok) {
      let details = "";
      try {
        details = await response.text();
      } catch {
        details = "";
      }
      throw new Error(`Google TTS APIの呼び出しに失敗しました。${details ? ` 詳細: ${details}` : ""}`);
    }

    const payload = (await response.json()) as GoogleTtsResponse;

    if (!payload.audioContent) {
      throw new Error("Google TTS APIから音声データを取得できませんでした。");
    }

    const audioBlob = base64ToBlob(payload.audioContent, "audio/mpeg");
    this.currentObjectUrl = URL.createObjectURL(audioBlob);
    this.currentAudio = new Audio(this.currentObjectUrl);
    this.currentAudio.playbackRate = options.playbackSpeed;
    this.currentAudio.onended = () => this.stop();

    await this.currentAudio.play();
  }
}
