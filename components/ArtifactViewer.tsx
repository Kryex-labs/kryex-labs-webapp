"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

/* Viewer for a shared Kryex Artifact.

   Kryex Server (kryex-cloud app/artifacts.py) decides who may see a share:
   public links open straight away; "specific people" and "organization"
   shares answer 401 until the viewer signs in with their Kryex account.

   The artifact is HTML someone else wrote, so it never runs as part of this
   page: it renders in an <iframe sandbox="allow-scripts"> (an opaque origin
   that can't read this site's storage, cookies or DOM) from srcdoc, with its
   own Content-Security-Policy that blocks every network request. The design
   kit it was built with (public/artifact-kit, a copy of Kryex Code's) is
   inlined so the page looks exactly as it did in the app. */

const API = process.env.NEXT_PUBLIC_KRYEX_API || "https://auth.kryexlabs.com";
const IDENTITY_URL = "https://dtbqczgyiqoawmulaean.supabase.co";
// Public client key (the same one Kryex Code ships); it only allows sign-in.
const IDENTITY_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR0YnFjemd5aXFvYXdtdWxhZWFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM4Mzc1MzksImV4cCI6MjA5OTQxMzUzOX0.sh7yfpT2RZT185qp_4yqpb6Xbmvef0z0h3_1_JzeqVc";
const SESSION_KEY = "kx-artifact-viewer-session";

const FRAME_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";

type Shared = { title: string; html: string; version: number; updated_at: string; access: string; owner: string };
type State =
  | { kind: "loading" }
  | { kind: "ready"; data: Shared }
  | { kind: "sign_in"; title: string; access: string; error?: string }
  | { kind: "denied"; message: string }
  | { kind: "missing"; message: string }
  | { kind: "error"; message: string };

function readSession(): { token: string; email: string } | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    return s && s.token ? s : null;
  } catch {
    return null;
  }
}

function frameDoc(html: string, css: string, js: string, theme: string) {
  const safe = (t: string) => t.replace(/<\/(script|style)/gi, "<\\/$1");
  return `<!doctype html><html data-kx-viewer data-theme="${theme}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${FRAME_CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${safe(css)}</style></head><body>${html}<script>${safe(js)}</script></body></html>`;
}

export default function ArtifactViewer({ token }: { token: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [kit, setKit] = useState<{ css: string; js: string } | null>(null);
  const [theme, setTheme] = useState("light");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [signedInAs, setSignedInAs] = useState("");
  const frameRef = useRef<HTMLIFrameElement>(null);

  const load = useCallback(async () => {
    const sess = readSession();
    setSignedInAs(sess?.email || "");
    try {
      const r = await fetch(`${API}/v1/shared/${encodeURIComponent(token)}`, {
        headers: sess ? { Authorization: `Bearer ${sess.token}` } : {},
        cache: "no-store",
      });
      const body = await r.json().catch(() => ({}));
      const detail = body?.detail;
      if (r.ok) return setState({ kind: "ready", data: body as Shared });
      if (r.status === 401) {
        try { sessionStorage.removeItem(SESSION_KEY); } catch {}
        return setState({ kind: "sign_in", title: detail?.title || "Shared artifact", access: detail?.access || "people",
          error: sess ? "Your sign-in expired. Sign in again." : undefined });
      }
      if (r.status === 403) return setState({ kind: "denied", message: typeof detail === "string" ? detail : "You don't have access to this artifact." });
      if (r.status === 404) return setState({ kind: "missing", message: typeof detail === "string" ? detail : "This link doesn't exist." });
      setState({ kind: "error", message: "Something went wrong opening this artifact. Try again in a moment." });
    } catch {
      setState({ kind: "error", message: "Couldn't reach Kryex. Check your connection and try again." });
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    Promise.all([fetch("/artifact-kit/kit.css").then((r) => r.text()), fetch("/artifact-kit/kit.js").then((r) => r.text())])
      .then(([css, js]) => setKit({ css, js }))
      .catch(() => setKit({ css: "", js: "" }));
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const set = () => setTheme(mq.matches ? "dark" : "light");
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);

  // Links inside the artifact open in a new tab (the frame itself has no network).
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frameRef.current?.contentWindow || !e.data || e.data.type !== "kx-open-link") return;
      const url = String(e.data.url || "");
      if (/^https?:\/\//i.test(url)) window.open(url, "_blank", "noopener,noreferrer");
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  const srcDoc = useMemo(
    () => (state.kind === "ready" && kit ? frameDoc(state.data.html, kit.css, kit.js, theme) : ""),
    [state, kit, theme],
  );

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setBusy(true);
    try {
      const r = await fetch(`${IDENTITY_URL}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: IDENTITY_KEY },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.access_token) {
        setState((s) => (s.kind === "sign_in" ? { ...s, error: "That email and password don't match a Kryex account." } : s));
        return;
      }
      try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: j.access_token, email: j.user?.email || email.trim() })); } catch {}
      setPassword("");
      setState({ kind: "loading" });
      await load();
    } catch {
      setState((s) => (s.kind === "sign_in" ? { ...s, error: "Couldn't reach Kryex. Try again." } : s));
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    try { sessionStorage.removeItem(SESSION_KEY); } catch {}
    setSignedInAs("");
    setState({ kind: "loading" });
    load();
  }

  const title = state.kind === "ready" ? state.data.title : state.kind === "sign_in" ? state.title : "Shared artifact";

  return (
    <div className="av">
      <header className="av-bar">
        <Link href="/" className="av-brand" aria-label="Kryex home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.png" alt="" width={22} height={22} />
          <span>Kryex</span>
        </Link>
        <span className="av-sep" aria-hidden="true" />
        <span className="av-title" title={title}>{title}</span>
        {state.kind === "ready" && state.data.owner ? <span className="av-meta">Shared by {state.data.owner}</span> : null}
        <span className="av-spacer" />
        {signedInAs ? (
          <button type="button" className="av-link" onClick={signOut}>Sign out {signedInAs}</button>
        ) : null}
        <Link href="/kryex-code" className="av-cta">Made with Kryex Code</Link>
      </header>

      <main className="av-main">
        {state.kind === "ready" && srcDoc ? (
          <iframe
            ref={frameRef}
            className="av-frame"
            title={state.data.title}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            srcDoc={srcDoc}
          />
        ) : state.kind === "loading" || (state.kind === "ready" && !srcDoc) ? (
          <div className="av-center"><div className="av-spin" aria-label="Loading" /></div>
        ) : state.kind === "sign_in" ? (
          <div className="av-center">
            <form className="av-card" onSubmit={signIn}>
              <h1>Sign in to open this artifact</h1>
              <p>
                {state.access === "org"
                  ? "It's shared with the people in an organization. Sign in with your Kryex account."
                  : "It's shared with specific people. Sign in with the Kryex account for the email it was shared with."}
              </p>
              <label>Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
              <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
              {state.error ? <div className="av-err">{state.error}</div> : null}
              <button className="btn btn-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
              <p className="av-small">No Kryex account yet? <Link href="/download">Get Kryex Code</Link> and create one with this email.</p>
            </form>
          </div>
        ) : (
          <div className="av-center">
            <div className="av-card">
              <h1>{state.kind === "denied" ? "You don't have access" : state.kind === "missing" ? "Link not available" : "Couldn't open it"}</h1>
              <p>{"message" in state ? state.message : ""}</p>
              {state.kind === "denied" && signedInAs ? (
                <button type="button" className="btn" onClick={signOut}>Sign in with a different account</button>
              ) : state.kind === "error" ? (
                <button type="button" className="btn" onClick={() => { setState({ kind: "loading" }); load(); }}>Try again</button>
              ) : null}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
