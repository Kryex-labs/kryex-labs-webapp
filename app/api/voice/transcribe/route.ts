import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Speech-to-text — Groq's hosted Whisper. Same provider/model as the
   TTS and chat legs of this voice feature, so one key covers the whole
   pipeline. No fallback here: if this fails, the client just re-records
   rather than guessing at a transcript from a different provider. */
export async function POST(req: NextRequest) {
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "Voice isn't configured on this deployment yet." }, { status: 503 });
  }

  try {
    const formData = await req.formData();
    const audio = formData.get("audio") as File | null;
    if (!audio) {
      return NextResponse.json({ transcript: "" }, { status: 400 });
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
      console.error("voice/transcribe: groq error", res.status, detail.slice(0, 300));
      return NextResponse.json({ transcript: "" }, { status: 502 });
    }

    const data = await res.json();
    return NextResponse.json({ transcript: data.text ?? "" });
  } catch (err) {
    console.error("voice/transcribe route failed", err);
    return NextResponse.json({ transcript: "" }, { status: 500 });
  }
}
