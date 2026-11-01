"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Provider, SignInError, enabledProviders, signInWithKryex, waitForSignIn } from "@/lib/kryex-session";

/* The sign-in choices on a locked artifact and on the Artifacts list: every way a Kryex account signs in.
   Each button opens Kryex's own sign-in in a popup (lib/kryex-session.ts); Kryex Server mints the session for a
   Kryex account and then decides whether that account may open the artifact. Providers the server has switched off
   aren't shown. Email covers password, email code and company SSO, and creating an account with an invited email. */

const ICONS: Record<string, ReactNode> = {
  google: (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.6 6.7 2.6 12S6.8 21.5 12 21.5c6.9 0 9.2-4.8 9.2-7.4 0-.5-.1-.9-.1-1.3H12Z" />
    </svg>
  ),
  github: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.5-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 3 .9.1-.7.4-1.1.6-1.4-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.6 9.6 0 0 1 5 0c1.9-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.4 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10 10 0 0 0 12 2Z" />
    </svg>
  ),
  microsoft: (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#F25022" d="M3 3h8.5v8.5H3z" /><path fill="#7FBA00" d="M12.5 3H21v8.5h-8.5z" />
      <path fill="#00A4EF" d="M3 12.5h8.5V21H3z" /><path fill="#FFB900" d="M12.5 12.5H21V21h-8.5z" />
    </svg>
  ),
  email: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" />
    </svg>
  ),
};

export default function KryexSignInOptions({ onSignedIn, initialError }: { onSignedIn: () => void; initialError?: string }) {
  const [providers, setProviders] = useState<Provider[] | null>(null);
  const [busy, setBusy] = useState<string>("");
  const [error, setError] = useState(initialError || "");
  const [blockedUrl, setBlockedUrl] = useState("");

  useEffect(() => { enabledProviders().then(setProviders); }, []);
  useEffect(() => { setError(initialError || ""); }, [initialError]);

  async function go(id: string) {
    setError(""); setBlockedUrl(""); setBusy(id);
    try {
      await signInWithKryex(id === "email" ? undefined : (id as Provider["id"]));
      onSignedIn();
    } catch (e) {
      const err = e as SignInError;
      if (err.kind === "blocked" && err.url) setBlockedUrl(err.url);
      else if (err.kind !== "cancelled") setError(err.message);
    } finally {
      setBusy("");
    }
  }

  async function continueBlocked(url: string) {
    setBusy("blocked");
    try {
      await waitForSignIn(url);
      onSignedIn();
    } catch (e) {
      setBlockedUrl(""); setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (blockedUrl) {
    return (
      <div className="kx-signin">
        <p className="av-small">Your browser blocked the sign-in window.</p>
        <a className="btn btn-primary" href={blockedUrl} target="_blank" rel="noopener" onClick={() => continueBlocked(blockedUrl)}>
          {busy === "blocked" ? "Waiting for sign-in…" : "Open sign-in"}
        </a>
        {error ? <div className="av-err" role="alert">{error}</div> : null}
      </div>
    );
  }

  const options = [...(providers || []).map((p) => ({ id: p.id, label: `Continue with ${p.label}` })),
    { id: "email", label: "Continue with email" }];
  return (
    <div className="kx-signin">
      {providers === null ? <div className="kx-signin-wait" aria-label="Loading sign-in options" /> : options.map((o) => (
        <button key={o.id} type="button" className="kx-signin-btn" onClick={() => go(o.id)} disabled={!!busy}>
          <span className="kx-signin-ico">{ICONS[o.id]}</span>
          <span>{busy === o.id ? "Waiting for sign-in…" : o.label}</span>
        </button>
      ))}
      {error ? <div className="av-err" role="alert">{error}</div> : null}
      <p className="av-small">Email covers a password, a one-time email code and your company&apos;s SSO. No Kryex account yet? Choose email and create one with the address it was shared with.</p>
    </div>
  );
}
