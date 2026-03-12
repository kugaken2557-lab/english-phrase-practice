type SynthesizeOptions = {
  text: string;
  playbackSpeed: number;
};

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

    const response = await fetch("/api/tts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        text: options.text,
        playbackSpeed: options.playbackSpeed
      })
    });

    if (!response.ok) {
      let details = "";
      try {
        details = await response.text();
      } catch {
        details = "";
      }
      throw new Error(`音声生成に失敗しました。${details ? ` 詳細: ${details}` : ""}`);
    }

    const audioBlob = await response.blob();
    this.currentObjectUrl = URL.createObjectURL(audioBlob);
    this.currentAudio = new Audio(this.currentObjectUrl);
    this.currentAudio.playbackRate = options.playbackSpeed;
    this.currentAudio.onended = () => this.stop();

    await this.currentAudio.play();
  }
}
