import { NextRequest, NextResponse, after } from "next/server";
import { checkRateLimit, tooManyRequests, windows } from "@/lib/rate-limit";
import { logError } from "@/lib/safe-log";
import { MAIL_ADDRESS, MAIL_FROM, escapeHtml, isMailConfigured, makeTransporter } from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* ═══════════════════════════════════════════════════════════════════════
   Careers applications (app/careers/*, components/CareersApplyForm.tsx) — through the same shared mailer as the demo
   form and the Kryex Pass waitlist (lib/mailer.ts). Each application sends:
     • to us: "New application: <role> — <name>", every field escaped, the LinkedIn post link first (or the post text), the
       resume attached (PDF, checked by its %PDF header, never stored or sent back);
     • to them: a thank-you (Reply-To the careers contact) (at most once a day per address, never to fake domains).
   Same protections as /api/pass-waitlist: honeypot, minimum fill time, per-visitor + global rate limits, size caps,
   one application per address per role per day. Only known roles are accepted.
   ═══════════════════════════════════════════════════════════════════════ */

const CAREERS_CONTACT = "deepak@kryexlabs.com";   // applicants can reply straight to the founder
const ROLES: Record<string, string> = { "content-marketing-intern": "Content & Community Intern" };
const RATE_POLICY = { perIp: [{ max: 3, windowMs: 30 * 60_000 }, { max: 6, windowMs: 24 * 60 * 60_000 }], global: windows.perHour(40) };
const RESUME_MAX = 2 * 1024 * 1024;
const MAX_BODY_BYTES = RESUME_MAX + 64 * 1024;   // the resume plus the text fields and multipart overhead (Vercel's cap is 4.5 MB)
const POST_LINK_RE = /^https:\/\/(www\.)?linkedin\.com\/[^\s<>"']+$/i;
const PROFILE_RE = /^https:\/\/(www\.)?linkedin\.com\/in\/[^\s/?#<>"']+\/?(\?[^\s<>"']*)?$/i;
const MIN_FILL_TIME_MS = 4_000;         // bots submit instantly; a person pasting a prepared post still takes longer
const EMAIL_RE = /^[^\s@<>"'(),;:\\]+@[^\s@<>"'(),;:\\]+\.[^\s@<>"'(),;:\\]+$/;
const NO_CONFIRM_DOMAIN = /(^|\.)(example\.(com|net|org)|test|invalid|localhost|local|example)$/i;
const YEARS = new Set(["1st year", "2nd year", "3rd year", "4th year", "5th year", "Postgraduate", "Graduated"]);
const DAY = 24 * 60 * 60_000;
const seen = new Map<string, number>();

function once(key: string): boolean {
  const now = Date.now();
  if (seen.size > 10000) seen.clear();
  const last = seen.get(key);
  if (last && now - last < DAY) return false;
  seen.set(key, now);
  return true;
}
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\u0000/g, "").trim().slice(0, max) : "");
// Single-line fields (they reach the email subject): no line breaks or control characters.
const line = (v: unknown, max: number) => str(v, max).replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
const safeDecode = (v: string) => { try { return decodeURIComponent(v); } catch { return ""; } };

function row(label: string, value: string, pre = false): string {
  if (!value) return "";
  return `<p style="margin:0 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#7A8090;">${label}</p>
    <p style="margin:0 0 18px;font-size:14px;color:#F3F5F9;line-height:1.65;${pre ? "white-space:pre-wrap;" : ""}">${value}</p>`;
}

function notificationHTML(a: Record<string, string>, roleTitle: string, where: string): string {
  const ts = new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  const link = (u: string) => (u ? `<a href="${u}" style="color:#2E90FF;text-decoration:none;">${u}</a>` : "");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><title>New application — Kryex Labs</title></head>
<body style="margin:0;padding:0;background:#06070A;font-family:Inter,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06070A;padding:40px 20px;"><tr><td align="center">
    <table width="600" cellpadding="0" cellspacing="0" style="background:#0F1116;border-radius:14px;overflow:hidden;">
      <tr><td style="padding:22px 32px;border-bottom:1px solid #1A1D25;">
        <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#2E90FF;">New application · ${roleTitle}</p>
        <h1 style="margin:6px 0 0;font-size:18px;font-weight:700;color:#F3F5F9;">${a.name}</h1>
        <p style="margin:6px 0 0;font-size:12.5px;color:#7A8090;">${a.college} · ${a.year}${where ? ` · ${where}` : ""}</p>
      </td></tr>
      <tr><td style="padding:28px 32px;">
        ${row("Email", `<a href="mailto:${a.email}" style="color:#2E90FF;text-decoration:none;">${a.email}</a>`)}
        ${row("Phone", a.phone)}
        ${a.postUrl ? `<div style="margin:0 0 22px;padding:16px 18px;border-radius:10px;background:#141821;">
          <p style="margin:0 0 6px;font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#7A8090;">Their LinkedIn post about Kryex Code</p>
          <a href="${a.postUrl}" style="font-size:15px;font-weight:600;color:#2E90FF;text-decoration:none;word-break:break-all;">${a.postUrl}</a></div>` : ""}
        ${row("LinkedIn profile", link(a.linkedin))}
        ${row("Resume", "Attached (PDF)")}
        ${row(a.postUrl ? "Post text" : "Post text (not published)", a.post, true)}
        ${row("Writing samples", a.samples, true)}
        ${row("Why this role", a.why, true)}
        <p style="margin:24px 0 0;font-size:11px;color:#545A69;">Received: ${ts} IST</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}

function confirmationHTML(name: string, roleTitle: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /><title>We received your application — Kryex Labs</title></head>
<body style="margin:0;padding:0;background:#06070A;font-family:Inter,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06070A;padding:48px 20px;"><tr><td align="center">
    <table width="560" cellpadding="0" cellspacing="0" style="background:#0F1116;border-radius:16px;overflow:hidden;">
      <tr><td style="height:3px;background:linear-gradient(90deg,#2E90FF 0%,#0A2460 100%);"></td></tr>
      <tr><td style="padding:36px 44px 8px;">
        <div style="display:inline-block;background:#F3F5F9;border-radius:8px;padding:10px 14px;margin:0 0 28px;line-height:0;">
          <img src="https://www.kryexlabs.com/kryex-logo.png" alt="Kryex Labs" width="110" style="display:block;height:auto;" />
        </div>
        <h1 style="margin:0 0 8px;font-size:26px;font-weight:700;color:#F3F5F9;line-height:1.2;">Thank you for applying.</h1>
        <p style="margin:24px 0 16px;font-size:14.5px;color:#B2B7C2;line-height:1.75;">Hi ${name},</p>
        <p style="margin:0 0 16px;font-size:14.5px;color:#B2B7C2;line-height:1.75;">
          Thank you for applying for <strong style="color:#F3F5F9;">${roleTitle}</strong> at Kryex Labs. We've received
          your application and will get back to you with an update.
        </p>
        <p style="margin:0 0 16px;font-size:14.5px;color:#B2B7C2;line-height:1.75;">
          Questions in the meantime? Just reply to this email.
        </p>
        <div style="height:1px;background:#1A1D25;margin:28px 0;"></div>
        <p style="margin:0 0 3px;font-size:14.5px;font-weight:700;color:#F3F5F9;">Deepak Khimavath</p>
        <p style="margin:0 0 3px;font-size:13px;color:#7A8090;">Founder, Kryex Labs</p>
        <p style="margin:8px 0 32px;font-size:12px;color:#545A69;">You're receiving this because this address was used to apply on kryexlabs.com/careers. If that wasn't you, ignore this email.</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}

/* Forward one application to Kryex Cloud (POST <KRYEX_CLOUD_URL>/v1/careers/applications, header X-Careers-Key).
   Off until both CAREERS_INGEST_KEY and KRYEX_CLOUD_URL are set. Contract: kryex-cloud migration 084 / careers endpoint
   (200 {ok,id[,duplicate]}, 422/413 validation, 401 wrong key, 503 not configured). The resume travels as base64.
   Never logs field contents; the key never reaches the browser. */
/* true = saved, false = tried and failed, null = storage not configured. */
async function saveApplication(fields: Record<string, string>, resume: Buffer): Promise<boolean | null> {
  const key = process.env.CAREERS_INGEST_KEY;
  const base = (process.env.KRYEX_CLOUD_URL || "").replace(/\/+$/, "");
  if (!key || !/^https:\/\//.test(base)) return null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const r = await fetch(`${base}/v1/careers/applications`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Careers-Key": key },
        body: JSON.stringify({
          role: fields.role, name: fields.name, email: fields.email, phone: fields.phone, college: fields.college,
          year: fields.year, linkedin: fields.linkedin, post_url: fields.postUrl, post_text: fields.post,
          samples: fields.samples, why: fields.why, location: fields.where,
          resume_name: fields.resumeName, resume_b64: resume.toString("base64"),
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (r.ok) return true;
      if (r.status < 500) { logError(`careers-apply: save refused (HTTP ${r.status})`); return false; }
    } catch (e) {
      if (attempt === 2) { logError("careers-apply: save failed twice", e); return false; }
    }
    await new Promise((res) => setTimeout(res, 1500));
  }
  logError("careers-apply: save failed twice (server error)");
  return false;
}

export async function POST(req: NextRequest) {
  try {
    const limited = checkRateLimit("careers-apply", req, RATE_POLICY);
    if (!limited.ok) return tooManyRequests(limited.retryAfterSec, { error: "Too many tries from this connection. Please wait a while and try again." });
    const declared = Number(req.headers.get("content-length") || "0");
    if (!declared || declared > MAX_BODY_BYTES) {
      return NextResponse.json({ error: declared ? "That's too large — keep your resume under 2 MB." : "Malformed request." }, { status: declared ? 413 : 411 });
    }
    if (!(req.headers.get("content-type") || "").startsWith("multipart/form-data")) return NextResponse.json({ error: "Malformed request." }, { status: 400 });
    let form: FormData;
    try { form = await req.formData(); } catch { return NextResponse.json({ error: "Malformed request." }, { status: 400 }); }
    const b = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
    const role = str(b.role, 60);
    const roleTitle = ROLES[role];
    if (!roleTitle) return NextResponse.json({ error: "That role isn't open." }, { status: 400 });
    const a = {
      name: line(b.name, 100), email: line(b.email, 254), phone: line(b.phone, 20).replace(/[^\d+()\s-]/g, ""),
      college: line(b.college, 160), year: line(b.year, 20), linkedin: line(b.linkedin, 300), postUrl: line(b.postUrl, 500),
      samples: str(b.samples, 1000), post: str(b.post, 3000), why: str(b.why, 800),
    };
    if (!a.name || !a.college || !YEARS.has(a.year)) {
      return NextResponse.json({ error: "Please fill in your name, college and year." }, { status: 400 });
    }
    if (!PROFILE_RE.test(a.linkedin)) return NextResponse.json({ error: "Please add your LinkedIn profile link (https://www.linkedin.com/in/…)." }, { status: 400 });
    if (a.postUrl && !POST_LINK_RE.test(a.postUrl)) return NextResponse.json({ error: "The post link should be a LinkedIn link (https://www.linkedin.com/…)." }, { status: 400 });
    if (!a.postUrl && a.post.length < 200) {
      return NextResponse.json({ error: "Please paste the link to your LinkedIn post — or the post text (at least 200 characters)." }, { status: 400 });
    }
    // The resume: required, PDF by its content (the %PDF- header), not by its name or declared type.
    const file = form.get("resume");
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Please attach your resume (PDF, up to 2 MB)." }, { status: 400 });
    if (file.size > RESUME_MAX) return NextResponse.json({ error: "Your resume is over 2 MB — please export a smaller PDF." }, { status: 413 });
    const pdf = Buffer.from(await file.arrayBuffer());
    if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-") return NextResponse.json({ error: "Please upload your resume as a PDF." }, { status: 400 });
    const resumeName = `Resume - ${a.name.replace(/[^\p{L}\p{N} ._-]+/gu, "").slice(0, 60) || "applicant"}.pdf`;
    if (!EMAIL_RE.test(a.email)) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    // Bots: a filled honeypot or an instant submit get a quiet success and no email.
    const loadedAt = Number(b.loadedAt);
    if ((b.website || "").trim() || !Number.isFinite(loadedAt) || Date.now() - loadedAt < MIN_FILL_TIME_MS) {
      return NextResponse.json({ ok: true });
    }
    if (!isMailConfigured()) {
      logError("careers-apply: SMTP_PASSWORD not set");
      return NextResponse.json({ error: "Applications aren't open right now. Please try again later." }, { status: 503 });
    }
    if (!once(`${role}:${a.email.toLowerCase()}`)) return NextResponse.json({ ok: true, already: true });

    const safe = Object.fromEntries(Object.entries(a).map(([k, v]) => [k, escapeHtml(v)])) as Record<string, string>;
    const city = req.headers.get("x-vercel-ip-city");
    const country = req.headers.get("x-vercel-ip-country");
    const rawWhere = [city ? safeDecode(city) : "", country || ""].filter(Boolean).join(", ").slice(0, 120);
    const where = escapeHtml(rawWhere);
    const domain = a.email.split("@").pop()?.toLowerCase() || "";
    const confirm = !NO_CONFIRM_DOMAIN.test(domain) && once(`confirm:${a.email.toLowerCase()}`);

    after(async () => {
      // Save first (for the Applicants page), then email; a failed save only marks the notification's subject.
      const saved = await saveApplication({ role, ...a, where: rawWhere, resumeName }, pdf);
      const transporter = makeTransporter();
      const send = async (opts: Parameters<typeof transporter.sendMail>[0], what: string) => {
        for (let attempt = 1; attempt <= 2; attempt++) {
          try { await transporter.sendMail(opts); return; } catch (e) {
            if (attempt === 2) logError(`careers-apply: ${what} failed twice`, e);
            else await new Promise((r) => setTimeout(r, 1500));
          }
        }
      };
      await send({ from: MAIL_FROM, to: MAIL_ADDRESS, replyTo: a.email,
        subject: `New application: ${roleTitle} — ${a.name}`.slice(0, 170) + (saved === false ? " (not saved to Applicants)" : ""),
        html: notificationHTML(safe, roleTitle, where),
        attachments: [{ filename: resumeName, content: pdf, contentType: "application/pdf" }] }, "notification");
      if (confirm) {
        await send({ from: MAIL_FROM, to: a.email, replyTo: CAREERS_CONTACT,
          subject: `Thank you for applying — ${roleTitle} at Kryex Labs`,
          html: confirmationHTML(safe.name, roleTitle) }, "confirmation");
      }
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    logError("careers-apply", e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
