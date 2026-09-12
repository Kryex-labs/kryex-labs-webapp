import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Text-to-speech — two real providers, tried in order, plus a third
   fallback (the browser's own SpeechSynthesis) that lives client-side
   in Krix.tsx since it needs no network call at all. If both server
   providers fail, this route fails and the client falls through to
   that final tier itself. */
const EL_VOICE_ID = "pNInz6obpgDQGcFmaJgB"; // "Adam" — ElevenLabs built-in, neutral professional voice
const EL_MODEL = "eleven_turbo_v2_5";

function sanitize(text: string) {
  return text.replace(/\*\*/g, "").replace(/[*_`#-]/g, "").replace(/\s+/g, " ").trim();
}

async function groqOrpheusTTS(text: string): Promise<ArrayBuffer> {
  const res = await fetch("https://api.groq.com/openai/v1/audio/speech", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: "canopylabs/orpheus-v1-english",
      input: text,
      voice: "daniel",
      response_format: "wav",
    }),
  });
  if (!res.ok) throw new Error(`groq_tts_${res.status}: ${await res.text()}`);
  return res.arrayBuffer();
}

async function elevenLabsTTS(text: string): Promise<ArrayBuffer> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("no_el_key");

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${EL_VOICE_ID}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "xi-api-key": key },
    body: JSON.stringify({
      text,
      model_id: EL_MODEL,
      voice_settings: { stability: 0.35, similarity_boost: 0.82, style: 0.45, use_speaker_boost: true },
    }),
  });
  if (!res.ok) throw new Error(`elevenlabs_${res.status}: ${await res.text()}`);
  return res.arrayBuffer();
}

export async function POST(req: NextRequest) {
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey && !process.env.ELEVENLABS_API_KEY) {
    return NextResponse.json({ error: "Voice isn't configured on this deployment yet." }, { status: 503 });
  }

  try {
    const { text } = await req.json();
    if (!text?.trim()) return NextResponse.json({ error: "No text" }, { status: 400 });

    const clean = sanitize(text);
    let audioBuffer: ArrayBuffer | null = null;
    let contentType = "audio/mpeg";

    if (groqKey) {
      try {
        audioBuffer = await groqOrpheusTTS(clean);
        contentType = "audio/wav";
      } catch (err) {
        console.warn("voice/speak: groq TTS failed, trying ElevenLabs", err);
      }
    }

    if (!audioBuffer) {
      try {
        audioBuffer = await elevenLabsTTS(clean);
        contentType = "audio/mpeg";
      } catch (err) {
        console.error("voice/speak: ElevenLabs also failed", err);
      }
    }

    if (!audioBuffer) {
      return NextResponse.json({ error: "All TTS providers failed" }, { status: 502 });
    }

    return new NextResponse(audioBuffer, {
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(audioBuffer.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("voice/speak route failed", err);
    return NextResponse.json({ error: "TTS failed" }, { status: 500 });
  }
}
