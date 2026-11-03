/* Signing in to Kryex from the website (the shared-artifact viewer and the Artifacts list).

   Uses Kryex's own hosted sign-in (auth.kryexlabs.com/auth/login), the same page Kryex Code opens, so every way
   a person signs in works here too: Google, Microsoft, GitHub, email + password and email code, and company SSO.

     1. POST /auth/session/init?client=web  -> a single-use `state` (marked as a website sign-in, so the finish page
                                               closes itself instead of launching the desktop app)
     2. a popup opens /auth/login?state=…    -> the person signs in there, on Kryex's domain
     3. this page polls /auth/oauth/poll     -> the session arrives once, and is deleted on the server as it's read

   The session is kept in sessionStorage only (gone when the tab closes) and sent as a bearer token; no cookies, so
   nothing here can be ridden by another site. */

export const KRYEX_API = (process.env.NEXT_PUBLIC_KRYEX_API || "https://auth.kryexlabs.com").replace(/\/$/, "");
const SESSION_KEY = "kx-artifact-viewer-session";
const POLL_MS = 1500;
const GIVE_UP_MS = 10 * 60 * 1000;

export type KryexSession = { token: string; email: string; exp: number };

function claims(jwt: string): { email?: string; exp?: number } {
  try {
    const part = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), "="));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))));
  } catch {
    return {};
  }
}

export function readSession(): KryexSession | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    if (!s || typeof s.token !== "string" || !s.token) return null;
    if (s.exp && s.exp * 1000 < Date.now() + 30_000) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

export function clearSession() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch {}
}

function saveSession(token: string): KryexSession {
  const c = claims(token);
  const s = { token, email: String(c.email || ""), exp: Number(c.exp || 0) };
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch {}
  return s;
}

export class SignInError extends Error {
  constructor(message: string, readonly kind: "blocked" | "cancelled" | "failed", readonly url?: string) {
    super(message);
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One look at the sign-in: the session once it has arrived, or the reason it failed (the server keeps the reason a
    sign-in was refused -- e.g. a suspended account -- so this page can say it instead of waiting for nothing). */
async function pollOnce(state: string): Promise<{ token: string; error: string }> {
  try {
    const r = await fetch(`${KRYEX_API}/auth/oauth/poll?state=${encodeURIComponent(state)}`, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (j && j.ok && typeof j.access_token === "string") return { token: j.access_token, error: "" };
    if (j && j.final && typeof j.error === "string") return { token: "", error: j.error };
    return { token: "", error: "" };
  } catch {
    return { token: "", error: "" };
  }
}

export type Provider = { id: "google" | "github" | "microsoft"; label: string };

/** The sign-in providers Kryex has switched on (GET /auth/providers). Email + password / email code is always there. */
export async function enabledProviders(): Promise<Provider[]> {
  try {
    const r = await fetch(`${KRYEX_API}/auth/providers`, { cache: "no-store" });
    const j = await r.json();
    return (j.providers || []).filter((p: { enabled?: boolean; id?: string }) => p.enabled && ["google", "github", "microsoft"].includes(String(p.id)));
  } catch {
    return [];
  }
}

/** Opens Kryex's sign-in in a popup and resolves with the session once the person has signed in. Call it straight
    from a click (the popup opens before any network call, so browsers don't block it). With a provider the popup
    goes straight to Google / GitHub / Microsoft; without one, to Kryex's sign-in page (email + password, email code,
    every provider, SSO). Either way the session is minted by Kryex Server for a Kryex account. */
export async function signInWithKryex(provider?: Provider["id"]): Promise<KryexSession> {
  const popup = window.open("about:blank", "kryex-sign-in", "popup,width=480,height=760");
  let state = "";
  try {
    // An explicit empty body: Google's load balancer refuses a POST without a Content-Length (411).
    const r = await fetch(`${KRYEX_API}/auth/session/init?client=web`, { method: "POST", body: "" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.state) throw new Error(r.status === 429 ? "Too many sign-in attempts. Wait a minute and try again." : "");
    state = String(j.state);
  } catch (e) {
    popup?.close();
    throw new SignInError((e as Error).message || "Couldn't reach Kryex. Check your connection and try again.", "failed");
  }
  let loginUrl = `${KRYEX_API}/auth/login?state=${encodeURIComponent(state)}`;
  if (provider) {
    try {
      const r = await fetch(`${KRYEX_API}/auth/oauth/init`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider, state }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && typeof j.authorize_url === "string" && /^https:\/\//.test(j.authorize_url)) loginUrl = j.authorize_url;
    } catch {
      /* falls back to Kryex's sign-in page, which offers the same provider */
    }
  }
  if (!popup || popup.closed) throw new SignInError("Your browser blocked the sign-in window.", "blocked", loginUrl);
  popup.location.href = loginUrl;

  const started = Date.now();
  while (Date.now() - started < GIVE_UP_MS) {
    await wait(POLL_MS);
    const got = await pollOnce(state);
    if (got.token) {
      try { popup.close(); } catch {}
      return saveSession(got.token);
    }
    // Refused (the popup shows the same reason): say it here too; the popup can stay for the person to read.
    if (got.error) throw new SignInError(got.error, "failed");
    if (popup.closed) {
      // The finish page closes itself right after the session is stored: one last look before calling it cancelled.
      const late = await pollOnce(state);
      if (late.token) return saveSession(late.token);
      if (late.error) throw new SignInError(late.error, "failed");
      throw new SignInError("Sign-in was closed before it finished.", "cancelled");
    }
  }
  try { popup.close(); } catch {}
  throw new SignInError("Sign-in took too long. Try again.", "failed");
}

/** For a sign-in window the browser blocked: the person opens it from a real link, and this keeps polling. */
export async function waitForSignIn(loginUrl: string): Promise<KryexSession> {
  const u = new URL(loginUrl);
  // Kryex's own page carries ?state=; a provider's page carries it too (OAuth `state`), or inside redirect_to.
  const state = u.searchParams.get("state") || new URL(u.searchParams.get("redirect_to") || "https://x/").searchParams.get("state") || "";
  const started = Date.now();
  while (Date.now() - started < GIVE_UP_MS) {
    await wait(POLL_MS);
    const got = await pollOnce(state);
    if (got.token) return saveSession(got.token);
    if (got.error) throw new SignInError(got.error, "failed");
  }
  throw new SignInError("Sign-in took too long. Try again.", "failed");
}
