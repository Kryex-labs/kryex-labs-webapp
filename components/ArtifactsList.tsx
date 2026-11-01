"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import ViewerThemeToggle from "@/components/ViewerThemeToggle";
import { KRYEX_API, KryexSession, SignInError, clearSession, readSession, signInWithKryex, waitForSignIn } from "@/lib/kryex-session";

/* www.kryexlabs.com/artifacts — the artifacts a signed-in person may open: their own live links, the ones shared
   with them by email, and the ones colleagues chose to show in their organization's list ("Show in Artifacts list"
   in Kryex Code's Share dialog). Kryex Server builds the list with the same checks as opening a link
   (GET /v1/artifacts/listed, kryex-cloud app/artifacts.py): titles and links only, never the content. */

type Item = { title: string; url: string; access: string; owner: string; updated_at: string; expires_at: string | null };
type Listed = { email: string; mine: Item[]; shared_with_me: Item[]; organization: Item[] };
type State =
  | { kind: "loading" }
  | { kind: "sign_in"; error?: string; blockedUrl?: string; waiting?: boolean }
  | { kind: "ready"; data: Listed }
  | { kind: "error"; message: string };

const ACCESS: Record<string, string> = { people: "Invited people", org: "Organization", public: "Anyone with the link" };

function ago(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const min = (Date.now() - d.getTime()) / 60_000;
  if (min < 60) return `${Math.max(1, Math.round(min))} min ago`;
  if (min < 1440) return `${Math.round(min / 60)} h ago`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function Section({ title, empty, items, showOwner }: { title: string; empty: string; items: Item[]; showOwner: boolean }) {
  return (
    <section className="al-sec">
      <h2>{title}</h2>
      {items.length ? (
        <ul className="al-list">
          {items.map((it) => (
            <li key={it.url}>
              <a href={it.url} className="al-row">
                <span className="al-name">{it.title}</span>
                <span className="al-sub">
                  {showOwner && it.owner ? <span>{it.owner}</span> : null}
                  <span>{ACCESS[it.access] || it.access}</span>
                  <span>Updated {ago(it.updated_at)}</span>
                  {it.expires_at ? <span>Expires {new Date(it.expires_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span> : null}
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="al-empty">{empty}</p>
      )}
    </section>
  );
}

export default function ArtifactsList() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [session, setSession] = useState<KryexSession | null>(null);

  const load = useCallback(async () => {
    const sess = readSession();
    setSession(sess);
    if (!sess) return setState({ kind: "sign_in" });
    try {
      const r = await fetch(`${KRYEX_API}/v1/artifacts/listed`, { headers: { Authorization: `Bearer ${sess.token}` }, cache: "no-store" });
      const body = await r.json().catch(() => ({}));
      if (r.ok) return setState({ kind: "ready", data: body as Listed });
      if (r.status === 401) { clearSession(); setSession(null); return setState({ kind: "sign_in", error: "Your sign-in expired. Sign in again." }); }
      if (r.status === 403) return setState({ kind: "error", message: typeof body?.detail === "string" ? body.detail : "This account can't open shared artifacts." });
      setState({ kind: "error", message: "Couldn't load your artifacts. Try again in a moment." });
    } catch {
      setState({ kind: "error", message: "Couldn't reach Kryex. Check your connection and try again." });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function signIn() {
    setState({ kind: "sign_in", waiting: true });
    try {
      await signInWithKryex();
      setState({ kind: "loading" });
      await load();
    } catch (e) {
      const err = e as SignInError;
      setState(err.kind === "blocked" && err.url ? { kind: "sign_in", blockedUrl: err.url }
        : { kind: "sign_in", error: err.kind === "cancelled" ? undefined : err.message });
    }
  }

  async function continueBlocked(url: string) {
    setState({ kind: "sign_in", waiting: true });
    try {
      await waitForSignIn(url);
      setState({ kind: "loading" });
      await load();
    } catch (e) {
      setState({ kind: "sign_in", error: (e as Error).message });
    }
  }

  function signOut() {
    clearSession();
    setSession(null);
    setState({ kind: "sign_in" });
  }

  return (
    <div className="av">
      <header className="av-bar">
        <Link href="/" className="av-brand" aria-label="Kryex home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.png" alt="" width={22} height={22} />
          <span>Kryex</span>
        </Link>
        <span className="av-sep" aria-hidden="true" />
        <span className="av-title">Artifacts</span>
        <span className="av-spacer" />
        <ViewerThemeToggle />
        {session ? <button type="button" className="av-link" onClick={signOut} title={`Signed in as ${session.email}`}>Sign out</button> : null}
        <Link href="/kryex-code" className="av-cta">Made with Kryex Code</Link>
      </header>
      <main className="av-main al-main">
        {state.kind === "loading" ? (
          <div className="av-center"><div className="av-spin" aria-label="Loading" /></div>
        ) : state.kind === "sign_in" ? (
          <div className="av-center">
            <div className="av-card">
              <h1>Your shared artifacts</h1>
              <p>Sign in with Kryex to see the artifacts shared with you and with your organization.</p>
              {state.blockedUrl ? (
                <a className="btn btn-primary" href={state.blockedUrl} target="_blank" rel="noopener" onClick={() => continueBlocked(state.blockedUrl!)}>Open Kryex sign-in</a>
              ) : (
                <button type="button" className="btn btn-primary" onClick={signIn} disabled={state.waiting}>{state.waiting ? "Waiting for sign-in…" : "Sign in with Kryex"}</button>
              )}
              {state.error ? <div className="av-err" role="alert">{state.error}</div> : null}
            </div>
          </div>
        ) : state.kind === "error" ? (
          <div className="av-center">
            <div className="av-card">
              <h1>Couldn&apos;t load artifacts</h1>
              <p>{state.message}</p>
              <button type="button" className="btn" onClick={() => { setState({ kind: "loading" }); load(); }}>Try again</button>
            </div>
          </div>
        ) : (
          <div className="al-wrap">
            <p className="al-who">Signed in as {state.data.email}</p>
            <Section title="Shared with you" empty="Nothing shared with you yet." items={state.data.shared_with_me} showOwner />
            <Section title="Your organization" empty="No one in your organization has listed an artifact yet." items={state.data.organization} showOwner />
            <Section title="Your links" empty="Share an artifact from Kryex Code and its link shows here." items={state.data.mine} showOwner={false} />
          </div>
        )}
      </main>
    </div>
  );
}
