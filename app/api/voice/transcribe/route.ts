import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, readJsonBody, tooManyRequests, windows } from "@/lib/rate-limit";
import { logError, logWarn } from "@/lib/safe-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Speech-to-text — Groq's hosted Whisper. Same provider/model as the
   TTS and chat legs of this voice feature, so one key covers the whole
   pipeline. No fallback here: if this fails, the client just re-records
   rather than guessing at a transcript from a different provider. */
/* One short recording per spoken turn; the client treats an empty
   transcript as "nothing heard" and simply keeps listening. */
const RATE_POLICY = { perIp: [windows.perMinute(10), windows.perHour(80)], global: windows.perHour(500) };
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const limited = checkRateLimit("voice-transcribe", req, RATE_POLICY);
  if (!limited.ok) return tooManyRequests(limited.retryAfterSec, { transcript: "" });

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_AUDIO_BYTES + 64 * 1024) {
    return NextResponse.json({ transcript: "" }, { status: 413 });
  }

  const key = process.env.GROQ_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "Voice isn't configured on this deployment yet." }, { status: 503 });
  }

  try {
    const formData = await req.formData();
    const audio = formData.get("audio");
    if (!audio || typeof audio === "string" || audio.size === 0) {
      return NextResponse.json({ transcript: "" }, { status: 400 });
    }
    if (audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ transcript: "" }, { status: 413 });
    }

    const groqForm = new FormData();
    groqForm.append("file", audio, "audio.webm");
    groqForm.append("model", "whisper-large-v3-turbo");
    groqForm.append("response_format", "json");
    groqForm.append("language", "en");

    const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: groqForm,
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      logError("voice/transcribe: groq error", `${res.status} ${detail}`);
      return NextResponse.json({ transcript: "" }, { status: 502 });
    }

    const data = await res.json();
    return NextResponse.json({ transcript: data.text ?? "" });
  } catch (err) {
    logError("voice/transcribe route failed", err);
    return NextResponse.json({ transcript: "" }, { status: 500 });
  }
}
