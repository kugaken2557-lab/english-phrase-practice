interface WorkerEnv {
  GOOGLE_API_KEY?: string;
}

interface WorkerContext<Env> {
  request: Request;
  env: Env;
}

type TtsRequestBody = {
  text?: unknown;
  playbackSpeed?: unknown;
};

type GoogleTtsResponse = {
  audioContent?: string;
};

function jsonResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=UTF-8",
      "Cache-Control": "no-store"
    }
  });
}

function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export async function onRequestPost(context: WorkerContext<WorkerEnv>): Promise<Response> {
  const apiKey = context.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    return jsonResponse("GOOGLE_API_KEY is not configured.", 500);
  }

  let payload: TtsRequestBody;
  try {
    payload = (await context.request.json()) as TtsRequestBody;
  } catch {
    return jsonResponse("Invalid JSON body.", 400);
  }

  const text = typeof payload.text === "string" ? payload.text.trim() : "";
  const playbackSpeed = typeof payload.playbackSpeed === "number" ? payload.playbackSpeed : NaN;

  if (!text) {
    return jsonResponse("text is required.", 400);
  }

  if (!Number.isFinite(playbackSpeed) || playbackSpeed < 0.5 || playbackSpeed > 2.0) {
    return jsonResponse("playbackSpeed must be between 0.5 and 2.0.", 400);
  }

  const googleResponse = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      input: {
        text
      },
      voice: {
        languageCode: "en-US",
        name: "en-US-Neural2-F"
      },
      audioConfig: {
        audioEncoding: "MP3",
        speakingRate: playbackSpeed
      }
    })
  });

  if (!googleResponse.ok) {
    let details = "";
    try {
      details = await googleResponse.text();
    } catch {
      details = "";
    }

    return jsonResponse(`Google TTS request failed.${details ? ` ${details}` : ""}`, 502);
  }

  const result = (await googleResponse.json()) as GoogleTtsResponse;
  if (!result.audioContent) {
    return jsonResponse("Google TTS did not return audioContent.", 502);
  }

  const audioBlob = new Blob([decodeBase64ToArrayBuffer(result.audioContent)], {
    type: "audio/mpeg"
  });

  return new Response(audioBlob, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "no-store"
    }
  });
}
