"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ViewerThemeToggle from "@/components/ViewerThemeToggle";
import { KRYEX_API, KryexSession, SignInError, clearSession, readSession, signInWithKryex, waitForSignIn } from "@/lib/kryex-session";
import { download, fileName, htmlToMarkdown, standaloneHtml } from "@/lib/artifact-export";

/* Viewer for a shared Kryex Artifact (/artifact/<token>, and the older /a/<token>).

   Kryex Server (kryex-cloud app/artifacts.py) decides who may see a share, on every view: the owner's access choice,
   the organization's policy, the link's expiry, and both accounts' standing. Public links open straight away;
   "people" and "organization" shares answer 401 until the viewer signs in with Kryex (lib/kryex-session.ts).

   The artifact is HTML someone else wrote, so it never runs as part of this page: it renders in an
   <iframe sandbox="allow-scripts allow-modals"> (an opaque origin that can't read this site's storage, cookies or
   DOM; allow-modals only so Print works) from srcdoc, with its own Content-Security-Policy that blocks every network
   request. The design kit it was built with (public/artifact-kit, a copy of Kryex Code's) is inlined so the page looks
   exactly as it did in the app. */

type Shared = {
  title: string; html: string; version: number; updated_at: string; access: string; owner: string;
  expires_at?: string | null; export?: boolean;
};
type State =
  | { kind: "loading" }
  | { kind: "ready"; data: Shared }
  | { kind: "sign_in"; access: string; error?: string; blockedUrl?: string; waiting?: boolean }
  | { kind: "denied"; message: string }
  | { kind: "missing"; message: string }
  | { kind: "expired"; message: string }
  | { kind: "error"; message: string };

// Inside the frame: Print on request from this page only.
const PRINT_LISTENER =
  "addEventListener('message',function(e){if(e.source===parent&&e.data&&e.data.type==='kx-print'){try{print()}catch(_){}}});";

function pageTheme(): "light" | "dark" {
  const t = document.documentElement.dataset.theme;
  if (t === "light" || t === "dark") return t;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function whenText(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const days = (d.getTime() - Date.now()) / 86_400_000;
  if (days < 1) return "Expires today";
  if (days < 2) return "Expires tomorrow";
  return `Expires ${d.toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
}

export default function ArtifactViewer({ token }: { token: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [kit, setKit] = useState<{ css: string; js: string } | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [session, setSession] = useState<KryexSession | null>(null);
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState("");
  const frameRef = useRef<HTMLIFrameElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const sess = readSession();
    setSession(sess);
    try {
      const r = await fetch(`${KRYEX_API}/v1/shared/${encodeURIComponent(token)}`, {
        headers: sess ? { Authorization: `Bearer ${sess.token}` } : {},
        cache: "no-store",
        referrerPolicy: "no-referrer",
      });
      const body = await r.json().catch(() => ({}));
      const detail = body?.detail;
      const msg = (fallback: string) => (typeof detail === "string" ? detail : fallback);
      if (r.ok) return setState({ kind: "ready", data: body as Shared });
      if (r.status === 401) {
        clearSession();
        setSession(null);
        return setState({ kind: "sign_in", access: detail?.access || "people",
          error: sess ? "Your sign-in expired. Sign in again." : undefined });
      }
      if (r.status === 403) return setState({ kind: "denied", message: msg("You don't have access to this artifact.") });
      if (r.status === 404) return setState({ kind: "missing", message: msg("This link doesn't exist.") });
      if (r.status === 410) return setState({ kind: "expired", message: msg("This link expired.") });
      if (r.status === 429) return setState({ kind: "error", message: "Too many requests from your network. Wait a minute and try again." });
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
    const set = () => setTheme(pageTheme());
    set();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", set);
    const mo = new MutationObserver(set);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => { mq.removeEventListener("change", set); mo.disconnect(); };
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

  // Export menu: close on outside click / Escape.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [menu]);

  const srcDoc = useMemo(
    () => (state.kind === "ready" && kit ? standaloneHtml(state.data.html, kit.css, kit.js, theme, state.data.title, PRINT_LISTENER) : ""),
    [state, kit, theme],
  );

  function flash(text: string) {
    setToast(text);
    setTimeout(() => setToast(""), 2200);
  }

  async function signIn() {
    setState((s) => (s.kind === "sign_in" ? { ...s, error: undefined, blockedUrl: undefined, waiting: true } : s));
    try {
      await signInWithKryex();
      setState({ kind: "loading" });
      await load();
    } catch (e) {
      const err = e as SignInError;
      if (err.kind === "blocked" && err.url) {
        setState((s) => (s.kind === "sign_in" ? { ...s, waiting: false, blockedUrl: err.url } : s));
        return;
      }
      setState((s) => (s.kind === "sign_in" ? { ...s, waiting: false, error: err.kind === "cancelled" ? undefined : err.message } : s));
    }
  }

  async function continueBlocked(url: string) {
    setState((s) => (s.kind === "sign_in" ? { ...s, waiting: true } : s));
    try {
      await waitForSignIn(url);
      setState({ kind: "loading" });
      await load();
    } catch (e) {
      setState((s) => (s.kind === "sign_in" ? { ...s, waiting: false, blockedUrl: undefined, error: (e as Error).message } : s));
    }
  }

  function signOut() {
    clearSession();
    setSession(null);
    setState({ kind: "loading" });
    load();
  }

  function exportAs(kind: "html" | "md" | "pdf") {
    setMenu(false);
    if (state.kind !== "ready" || !kit) return;
    const { title, html } = state.data;
    if (kind === "html") {
      download(fileName(title, "html"), "text/html;charset=utf-8", standaloneHtml(html, kit.css, kit.js, "light", title));
      flash("HTML file saved");
    } else if (kind === "md") {
      download(fileName(title, "md"), "text/markdown;charset=utf-8", htmlToMarkdown(html, title));
      flash("Markdown file saved");
    } else {
      frameRef.current?.contentWindow?.postMessage({ type: "kx-print" }, "*");
    }
  }

  const title = state.kind === "ready" ? state.data.title : "Shared artifact";
  const expires = state.kind === "ready" ? whenText(state.data.expires_at) : "";
  const canExport = state.kind === "ready" && state.data.export !== false && !!kit;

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
        {expires ? <span className="av-meta av-exp">{expires}</span> : null}
        <span className="av-spacer" />
        {canExport ? (
          <div className="av-menu" ref={menuRef}>
            <button type="button" className="av-btn" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>
              <span>Export</span>
            </button>
            {menu ? (
              <div className="av-pop" role="menu">
                <button type="button" role="menuitem" onClick={() => exportAs("html")}><b>HTML</b><small>Standalone web page</small></button>
                <button type="button" role="menuitem" onClick={() => exportAs("md")}><b>Markdown</b><small>.md text file</small></button>
                <button type="button" role="menuitem" onClick={() => exportAs("pdf")}><b>PDF</b><small>Print, then Save as PDF</small></button>
              </div>
            ) : null}
          </div>
        ) : null}
        <ViewerThemeToggle />
        {session ? (
          <button type="button" className="av-link" onClick={signOut} title={`Signed in as ${session.email}`}>Sign out</button>
        ) : null}
        <Link href="/kryex-code" className="av-cta">Made with Kryex Code</Link>
      </header>

      <main className="av-main">
        {state.kind === "ready" && srcDoc ? (
          <iframe
            ref={frameRef}
            className="av-frame"
            title={state.data.title}
            sandbox="allow-scripts allow-modals"
            referrerPolicy="no-referrer"
            srcDoc={srcDoc}
          />
        ) : state.kind === "loading" || (state.kind === "ready" && !srcDoc) ? (
          <div className="av-center"><div className="av-spin" aria-label="Loading" /></div>
        ) : state.kind === "sign_in" ? (
          <div className="av-center">
            <div className="av-card">
              <div className="av-ico" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
              </div>
              <h1>Sign in to open this artifact</h1>
              <p>
                {state.access === "org"
                  ? "It's shared with the people in an organization. Sign in with your Kryex account to open it."
                  : "It's shared with the people its owner invited. Sign in with the Kryex account for the email you were invited with."}
              </p>
              {state.blockedUrl ? (
                <>
                  <p className="av-small">Your browser blocked the sign-in window.</p>
                  <a className="btn btn-primary" href={state.blockedUrl} target="_blank" rel="noopener" onClick={() => continueBlocked(state.blockedUrl!)}>
                    Open Kryex sign-in
                  </a>
                </>
              ) : (
                <button type="button" className="btn btn-primary" onClick={signIn} disabled={state.waiting}>
                  {state.waiting ? "Waiting for sign-in…" : "Sign in with Kryex"}
                </button>
              )}
              {state.error ? <div className="av-err" role="alert">{state.error}</div> : null}
              <p className="av-small">Google, Microsoft, GitHub, email or your company&apos;s SSO. No account yet? <Link href="/download">Get Kryex Code</Link>.</p>
            </div>
          </div>
        ) : (
          <div className="av-center">
            <div className="av-card">
              <h1>
                {state.kind === "denied" ? "You don't have access" : state.kind === "missing" ? "Link not available"
                  : state.kind === "expired" ? "This link expired" : "Couldn't open it"}
              </h1>
              <p>{"message" in state ? state.message : ""}</p>
              {state.kind === "denied" && session ? (
                <button type="button" className="btn" onClick={signOut}>Sign in with a different account</button>
              ) : state.kind === "error" ? (
                <button type="button" className="btn" onClick={() => { setState({ kind: "loading" }); load(); }}>Try again</button>
              ) : null}
            </div>
          </div>
        )}
      </main>
      {toast ? <div className="av-toast" role="status">{toast}</div> : null}
    </div>
  );
}
