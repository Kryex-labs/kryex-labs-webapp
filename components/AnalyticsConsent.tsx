"use client";

/* Asked first in the EU / EEA, the UK and Switzerland (lib/visit.ts sets the kx_ask flag there): may we use the site
   analytics cookie? "Allow" or "No thanks" is remembered for a year; "No thanks" also removes our analytics cookies
   (the middleware does that on the next page). Everyone else never sees this. See /privacy#cookies. */

import { useEffect, useState } from "react";
import Link from "next/link";

const YEAR_S = 365 * 24 * 3600;

function readCookie(name: string): string | null {
  const m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : null;
}

function writeCookie(name: string, value: string, maxAge: number) {
  const onKryex = /(^|\.)kryexlabs\.com$/.test(location.hostname);
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax`
    + (location.protocol === "https:" ? "; Secure" : "") + (onKryex ? "; Domain=.kryexlabs.com" : "");
}

export default function AnalyticsConsent() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(readCookie("kx_ask") === "1" && readCookie("kx_consent") === null);
  }, []);

  if (!open) return null;

  const answer = (allow: boolean) => {
    writeCookie("kx_consent", allow ? "1" : "0", YEAR_S);
    document.cookie = "kx_ask=; Path=/; Max-Age=0; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
    setOpen(false);
  };

  return (
    <div className="kx-consent" role="region" aria-label="Analytics cookie choice">
      <p className="kx-consent-text">
        Can we use one cookie to see which pages help people and how they found Kryex? No ads, nothing sold.{" "}
        <Link href="/privacy#cookies">Details</Link>
      </p>
      <div className="kx-consent-actions">
        <button type="button" className="kx-consent-btn" onClick={() => answer(false)}>No thanks</button>
        <button type="button" className="kx-consent-btn kx-consent-primary" onClick={() => answer(true)}>Allow</button>
      </div>
    </div>
  );
}
