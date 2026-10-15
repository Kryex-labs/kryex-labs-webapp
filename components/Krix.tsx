"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import * as I from "./Icons";
import { ALL_DOC_PAGES } from "@/lib/docs-nav";

/* ═══════════════════════════════════════════════════════════════════════
   Krix — the voice engine, lifted out of AskAssistant and mounted once in
   the root layout so it survives page navigation. AskAssistant remounts
   fresh on every route (each page renders its own instance with its own
   props), so a voice session that lived inside it died the instant the
   visitor — or Krix itself, after a confirmed navigation — moved to a
   different page. Living here instead, above the router's {children},
   means the mic stream, audio context, and listening loop are untouched
   by a client-side route change; only a real full-page reload tears them
   down, same as any other browser tab.

   Text and voice still share one `turns` log (moved here from
   AskAssistant for the same reason: it needs to survive the same
   navigations), still persisted to localStorage so it also survives a
   full browser close/reopen, still cleared only by the explicit "Clear
   conversation" button in AskAssistant.

   Page grounding for voice is resolved from the URL rather than from
   AskAssistant's props, since the engine has no props of its own — see
   pageMetaForPath below. It reads the same #page-content every page (or
   docs layout) already wraps its real content in. */

export type DocsPageRef = { slug: string; title: string };
type Turn = { role: "user" | "assistant"; content: string; readPage?: boolean; readLabel?: string | null };
type VoiceState = "idle" | "listening" | "processing" | "speaking" | "paused" | "error";
type PendingNav = { path: string; label: string } | null;

const TURNS_KEY = "kryex-ask-turns";
const MAX_STORED_TURNS = 40;

const SPEECH_THRESHOLD = 0.015;
const SILENCE_THRESHOLD = 0.008;
const SILENCE_MS = 1800;
const INTERRUPT_THRESHOLD = 0.022;
const INTERRUPT_SUSTAIN_MS = 350;

function splitSentences(text: string): string[] {
  const parts = text.match(/[^.!?]+(?:[.!?]+\s*|$)/g) ?? [text];
  return parts.map((s) => s.trim()).filter((s) => s.length >= 4);
}

const DOCS_PAGE_REFS: DocsPageRef[] = ALL_DOC_PAGES.map((p) => ({ slug: p.slug, title: p.title }));

/* Mirrors the routes each page actually exists at. Voice has no props of
   its own to tell it what page it's on, so it derives the same
   pageLabel/docsPages every page already passes to AskAssistant from the
   URL itself — kept in sync with the app directory's page routes and
   Nav.tsx by hand. */
function pageMetaForPath(pathname: string): { pageLabel: string; docsPages: DocsPageRef[] } {
  if (pathname.startsWith("/docs")) return { pageLabel: "Docs", docsPages: DOCS_PAGE_REFS };
  if (pathname.startsWith("/kryex-code")) return { pageLabel: "Kryex Code", docsPages: [] };
  if (pathname.startsWith("/kryex-admin")) return { pageLabel: "Kryex Admin", docsPages: [] };
  if (pathname.startsWith("/security")) return { pageLabel: "Security", docsPages: [] };
  if (pathname.startsWith("/about")) return { pageLabel: "About", docsPages: [] };
  if (pathname.startsWith("/demo")) return { pageLabel: "Demo", docsPages: [] };
  if (pathname.startsWith("/pricing")) return { pageLabel: "Pricing", docsPages: [] };
  if (pathname.startsWith("/download")) return { pageLabel: "Download", docsPages: [] };
  if (pathname.startsWith("/legal")) return { pageLabel: "License Agreement", docsPages: [] };
  if (pathname.startsWith("/privacy")) return { pageLabel: "Privacy", docsPages: [] };
  if (pathname.startsWith("/terms")) return { pageLabel: "Terms", docsPages: [] };
  return { pageLabel: "Home", docsPages: [] };
}

type KrixContextValue = {
  turns: Turn[];
  setTurns: React.Dispatch<React.SetStateAction<Turn[]>>;
  voiceState: VoiceState;
  voiceError: string | null;
  pendingNav: PendingNav;
  isActive: boolean;
  isPaused: boolean;
  startVoiceSession: () => Promise<void>;
  endVoiceSession: () => void;
  togglePause: () => void;
  confirmNavigate: () => void;
  dismissNav: () => void;
};

const KrixContext = createContext<KrixContextValue | null>(null);

export function useKrix() {
  const ctx = useContext(KrixContext);
  if (!ctx) throw new Error("useKrix must be used inside <KrixProvider>");
  return ctx;
}

export default function KrixProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [turns, setTurns] = useState<Turn[]>([]);
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [pendingNav, setPendingNav] = useState<PendingNav>(null);
  const [floaterExpanded, setFloaterExpanded] = useState(false);

  const turnsRef = useRef<Turn[]>([]);
  const voiceActiveRef = useRef(false);
  const pausedRef = useRef(false);
  const pathnameRef = useRef(pathname);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const vadIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechDetectedRef = useRef(false);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  /* Restore/persist the shared conversation — this now runs exactly
     once (this provider mounts once, in the root layout), not per page. */
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(TURNS_KEY) || "[]");
      if (Array.isArray(saved) && saved.length > 0) setTurns(saved);
    } catch {
      /* private mode, or corrupted storage — start fresh rather than throw */
    }
  }, []);

  useEffect(() => {
    try {
      if (turns.length > 0) localStorage.setItem(TURNS_KEY, JSON.stringify(turns.slice(-MAX_STORED_TURNS)));
      else localStorage.removeItem(TURNS_KEY);
    } catch {
      /* private mode — conversation just won't survive a reload */
    }
  }, [turns]);

  /* ── TTS: browser fallback (final tier, no network) ───────────── */
  const speakWithBrowser = useCallback((text: string): Promise<void> => {
    return new Promise((resolve) => {
      if (!("speechSynthesis" in window)) return resolve();
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.rate = 0.97;
      const applyVoice = () => {
        const voices = window.speechSynthesis.getVoices();
        const pick =
          voices.find((v) => v.name.includes("Google") && v.lang === "en-US") ||
          voices.find((v) => v.lang.startsWith("en-US") && !v.localService) ||
          voices.find((v) => v.lang.startsWith("en"));
        if (pick) utt.voice = pick;
      };
      if (window.speechSynthesis.getVoices().length > 0) applyVoice();
      else window.speechSynthesis.addEventListener("voiceschanged", applyVoice, { once: true });
      utt.onend = () => resolve();
      utt.onerror = () => resolve();
      window.speechSynthesis.speak(utt);
    });
  }, []);

  const fetchTTSBlob = useCallback(async (text: string): Promise<Blob | null> => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const res = await fetch("/api/voice/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) return null;
      const blob = await res.blob();
      return blob.type.startsWith("audio/") ? blob : null;
    } catch {
      return null;
    }
  }, []);

  /* Plays one clip while watching the mic for the visitor talking over
     it — a genuine barge-in, not just a "stop" button. Also bails the
     moment the session is paused, so pausing mid-sentence actually cuts
     Krix off rather than letting it finish talking. */
  const playBlobWithInterrupt = useCallback((blob: Blob): Promise<boolean> => {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      currentAudioRef.current = audio;
      let speechMs = 0;
      const vad = setInterval(() => {
        if (!voiceActiveRef.current || pausedRef.current) {
          clearInterval(vad);
          audio.pause();
          URL.revokeObjectURL(url);
          currentAudioRef.current = null;
          resolve(false);
          return;
        }
        if (!analyserRef.current) return;
        const buf = new Float32Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        if (rms > INTERRUPT_THRESHOLD) {
          speechMs += 80;
          if (speechMs >= INTERRUPT_SUSTAIN_MS) {
            clearInterval(vad);
            audio.pause();
            URL.revokeObjectURL(url);
            currentAudioRef.current = null;
            resolve(false);
          }
        } else {
          speechMs = Math.max(0, speechMs - 30);
        }
      }, 80);
      const done = (completed: boolean) => {
        clearInterval(vad);
        URL.revokeObjectURL(url);
        currentAudioRef.current = null;
        resolve(completed);
      };
      audio.onended = () => done(true);
      audio.onerror = () => done(true);
      audio.play().catch(() => done(true));
    });
  }, []);

  const speakText = useCallback(
    async (text: string): Promise<void> => {
      const sentences = splitSentences(text);
      if (sentences.length === 0) return;
      const audioPromises = sentences.map((s) => fetchTTSBlob(s));
      for (let i = 0; i < sentences.length; i++) {
        if (!voiceActiveRef.current || pausedRef.current) break;
        const blob = await audioPromises[i];
        if (!blob) {
          await speakWithBrowser(sentences[i]);
          continue;
        }
        const completed = await playBlobWithInterrupt(blob);
        if (!completed) break;
      }
    },
    [fetchTTSBlob, playBlobWithInterrupt, speakWithBrowser],
  );

  const recordUntilSilence = useCallback((): Promise<Blob | null> => {
    return new Promise((resolve) => {
      if (!streamRef.current || !analyserRef.current || !voiceActiveRef.current) return resolve(null);
      speechDetectedRef.current = false;
      chunksRef.current = [];
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      const recorder = new MediaRecorder(streamRef.current, mimeType ? { mimeType } : {});
      recorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        if (vadIntervalRef.current) {
          clearInterval(vadIntervalRef.current);
          vadIntervalRef.current = null;
        }
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        resolve(chunksRef.current.length > 0 ? new Blob(chunksRef.current, { type: mimeType || "audio/webm" }) : null);
      };
      recorder.start(100);
      const analyser = analyserRef.current;
      const floatBuf = new Float32Array(analyser.frequencyBinCount);
      vadIntervalRef.current = setInterval(() => {
        if (!voiceActiveRef.current || pausedRef.current) {
          clearInterval(vadIntervalRef.current!);
          vadIntervalRef.current = null;
          if (recorder.state !== "inactive") recorder.stop();
          return;
        }
        analyser.getFloatTimeDomainData(floatBuf);
        let sum = 0;
        for (let i = 0; i < floatBuf.length; i++) sum += floatBuf[i] * floatBuf[i];
        const rms = Math.sqrt(sum / floatBuf.length);
        if (rms > SPEECH_THRESHOLD && !speechDetectedRef.current) {
          speechDetectedRef.current = true;
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
            silenceTimerRef.current = null;
          }
        }
        if (speechDetectedRef.current) {
          if (rms < SILENCE_THRESHOLD) {
            if (!silenceTimerRef.current) {
              silenceTimerRef.current = setTimeout(() => {
                if (recorder.state !== "inactive") recorder.stop();
              }, SILENCE_MS);
            }
          } else if (rms > SPEECH_THRESHOLD && silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
            silenceTimerRef.current = null;
          }
        }
      }, 80);
    });
  }, []);

  const askKrix = useCallback(
    async (question: string, history: Turn[]) => {
      const meta = pageMetaForPath(pathnameRef.current);
      const pageContent = document.getElementById("page-content")?.innerText ?? "";
      const res = await fetch("/api/voice/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          pageContent,
          pageLabel: meta.pageLabel,
          docsPages: meta.docsPages,
          history: history.filter((t) => t.content.trim()),
        }),
      });
      return res.json() as Promise<{ response?: string; navigate?: { path: string; label: string } | null; readPage?: boolean; readLabel?: string | null }>;
    },
    [],
  );

  const runVoiceLoop = useCallback(async () => {
    while (voiceActiveRef.current) {
      if (pausedRef.current) {
        await new Promise((r) => setTimeout(r, 200));
        continue;
      }
      setVoiceState("listening");
      const blob = await recordUntilSilence();
      if (!voiceActiveRef.current) break;
      if (pausedRef.current || !blob) continue;

      setVoiceState("processing");
      try {
        const fd = new FormData();
        fd.append("audio", blob, "audio.webm");
        const tRes = await fetch("/api/voice/transcribe", { method: "POST", body: fd });
        if (!voiceActiveRef.current) break;
        const { transcript } = await tRes.json();
        if (!transcript?.trim()) continue;
        if (!voiceActiveRef.current) break;

        const withUser: Turn[] = [...turnsRef.current, { role: "user", content: transcript }];
        setTurns(withUser);

        const { response, navigate, readPage, readLabel } = await askKrix(transcript, withUser.slice(0, -1));
        if (!response || !voiceActiveRef.current) break;

        setTurns((t) => [...t, { role: "assistant", content: response, readPage, readLabel }]);
        if (navigate?.path) setPendingNav(navigate);

        setVoiceState("speaking");
        await speakText(response);
      } catch (err) {
        console.error("Voice loop error:", err);
        if (voiceActiveRef.current) await new Promise((r) => setTimeout(r, 1000));
      }
    }
  }, [recordUntilSilence, askKrix, speakText]);

  const endVoiceSession = useCallback(() => {
    voiceActiveRef.current = false;
    pausedRef.current = false;
    setFloaterExpanded(false);
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (recorderRef.current?.state !== "inactive") recorderRef.current?.stop();
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    analyserRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setVoiceState("idle");
    setPendingNav(null);
  }, []);

  const startVoiceSession = useCallback(async () => {
    setVoiceError(null);
    setVoiceState("processing");
    setFloaterExpanded(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, sampleRate: 16000 },
      });
      streamRef.current = stream;
      voiceActiveRef.current = true;
      pausedRef.current = false;

      const AudioCtxCls = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtxCls();
      if (audioCtx.state === "suspended") await audioCtx.resume();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.8;
      source.connect(analyser);
      analyserRef.current = analyser;

      /* A real, grounded introduction — not a scripted "hi, how can I
         help" — so it opens with something honest about the product
         rather than small talk. Same tool-calling contract as every
         other turn: it can only state what read_current_page actually
         returns, nothing pre-baked here. */
      try {
        const { response, navigate, readPage, readLabel } = await askKrix(
          "The visitor just opened the voice assistant and hasn't asked anything yet. Open with a short, genuine, architecture-level introduction to what Kryex actually is and what this specific page covers — not generic assistant small talk, nothing you can't back up from the page content.",
          [],
        );
        if (voiceActiveRef.current && response) {
          setTurns((t) => [...t, { role: "assistant", content: response, readPage, readLabel }]);
          if (navigate?.path) setPendingNav(navigate);
          setVoiceState("speaking");
          await speakText(response);
        }
      } catch (err) {
        console.error("Krix greeting failed:", err);
      }

      runVoiceLoop();
    } catch (err) {
      console.error("Voice session start error:", err);
      const name = err instanceof DOMException ? err.name : "";
      setVoiceError(
        name === "NotAllowedError"
          ? "Microphone access was denied. Allow it in your browser and try again."
          : "Could not start the voice session. Try again.",
      );
      setVoiceState("error");
      voiceActiveRef.current = false;
    }
  }, [runVoiceLoop, askKrix, speakText]);

  const togglePause = useCallback(() => {
    if (!voiceActiveRef.current) return;
    const next = !pausedRef.current;
    pausedRef.current = next;
    if (next) {
      if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
      if (vadIntervalRef.current) {
        clearInterval(vadIntervalRef.current);
        vadIntervalRef.current = null;
      }
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      if (currentAudioRef.current) currentAudioRef.current.pause();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      setVoiceState("paused");
    } else {
      setVoiceState("listening");
    }
  }, []);

  const dismissNav = useCallback(() => setPendingNav(null), []);

  /* Confirmed navigation keeps the session alive — the entire point of
     this refactor — and never does a hard page load, even for a
     hash-anchor target, so the mic/audio context survive the move.
     Hash targets get a client-side push to the base route followed by a
     manual scrollIntoView once the section has actually rendered. */
  const confirmNavigate = useCallback(() => {
    if (!pendingNav) return;
    const { path, label } = pendingNav;
    setPendingNav(null);
    const [base, hash] = path.split("#");
    const samePage = (base || "/") === pathnameRef.current;
    if (hash) {
      if (!samePage) router.push(base || "/");
      setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" }), samePage ? 0 : 450);
    } else {
      router.push(path);
    }
    if (voiceActiveRef.current && !pausedRef.current) {
      setTimeout(() => speakText(`Done — you're on the ${label} section now.`), hash && !samePage ? 550 : 200);
    }
  }, [pendingNav, router, speakText]);

  useEffect(() => () => endVoiceSession(), [endVoiceSession]);

  const isActive = voiceState !== "idle" && voiceState !== "error";
  const isPaused = voiceState === "paused";

  const value: KrixContextValue = {
    turns,
    setTurns,
    voiceState,
    voiceError,
    pendingNav,
    isActive,
    isPaused,
    startVoiceSession,
    endVoiceSession,
    togglePause,
    confirmNavigate,
    dismissNav,
  };

  const statusLabel: Record<VoiceState, string> = {
    idle: "",
    listening: "Listening…",
    processing: "Thinking…",
    speaking: "Speaking…",
    paused: "Paused",
    error: "",
  };

  const lastAssistantTurn = [...turns].reverse().find((t) => t.role === "assistant");

  return (
    <KrixContext.Provider value={value}>
      {children}
      {isActive && (
        <div className={`krix-floater ${floaterExpanded ? "expanded" : ""}`}>
          {floaterExpanded && (
            <div className="krix-floater-card">
              <div className="krix-floater-head">
                <span className={`krix-floater-dot ${voiceState}`} />
                <span className="krix-floater-status">{statusLabel[voiceState]}</span>
                <button type="button" className="krix-floater-collapse" onClick={() => setFloaterExpanded(false)} aria-label="Minimize">
                  <I.ChevronDown className="ico ico-xs" />
                </button>
              </div>
              {lastAssistantTurn && <p className="krix-floater-line">{lastAssistantTurn.content}</p>}
              {pendingNav && (
                <div className="krix-floater-nav">
                  <span>
                    Go to <strong>{pendingNav.label}</strong>?
                  </span>
                  <div className="krix-floater-nav-actions">
                    <button type="button" className="kx-approval-btn" onClick={dismissNav}>
                      Not now
                    </button>
                    <button type="button" className="kx-approval-btn primary" onClick={confirmNavigate}>
                      Go
                    </button>
                  </div>
                </div>
              )}
              <div className="krix-floater-actions">
                <button type="button" className="krix-floater-btn" onClick={togglePause}>
                  {isPaused ? <I.Play className="ico ico-xs" /> : <I.Pause className="ico ico-xs" />}
                  {isPaused ? "Resume" : "Pause"}
                </button>
                <button type="button" className="krix-floater-btn danger" onClick={endVoiceSession}>
                  <I.MicOff className="ico ico-xs" />
                  End
                </button>
              </div>
            </div>
          )}
          {!floaterExpanded && (
            <>
              <button
                type="button"
                className={`krix-floater-orb ${voiceState}`}
                onClick={() => setFloaterExpanded(true)}
                aria-label="Krix is active — open controls"
                title="Krix is active"
              >
                <I.Mic className="ico ico-sm" />
              </button>
              {pendingNav && (
                <div className="krix-floater-nav standalone">
                  <span>
                    Go to <strong>{pendingNav.label}</strong>?
                  </span>
                  <div className="krix-floater-nav-actions">
                    <button type="button" className="kx-approval-btn" onClick={dismissNav}>
                      Not now
                    </button>
                    <button type="button" className="kx-approval-btn primary" onClick={confirmNavigate}>
                      Go
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </KrixContext.Provider>
  );
}
