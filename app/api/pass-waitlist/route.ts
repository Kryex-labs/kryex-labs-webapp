import { NextRequest, NextResponse, after } from "next/server";
import { checkRateLimit, readJsonBody, tooManyRequests, windows } from "@/lib/rate-limit";
import { logError } from "@/lib/safe-log";
import { MAIL_ADDRESS, MAIL_FROM, escapeHtml, isMailConfigured, makeTransporter } from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* ═══════════════════════════════════════════════════════════════════════
   Kryex Pass waitlist — through the same shared mailer as the demo form and
   the download notifications (lib/mailer.ts, the Hostinger mailbox).

   Each signup sends two emails:
     • to us: "New Kryex Pass waitlist signup" — the address and the models
       they said they'd use most (optional), so demand per provider is
       visible before Kryex Pass has a price;
     • to them: a short "you're on the list" confirmation. No price, no
       terms, no promised date — none are set.

   Same protections as /api/contact: a honeypot field, a minimum fill time,
   per-visitor and global rate limits, every value escaped before it reaches
   an HTML email, and no confirmation to addresses that can't be real (or
   more than once a day per address), so the form can't be used to send mail
   to strangers. ═══════════════════════════════════════════════════════ */

const RATE_POLICY = { perIp: [{ max: 3, windowMs: 10 * 60_000 }, { max: 6, windowMs: 24 * 60 * 60_000 }], global: windows.perHour(60) };
const MAX_BODY_BYTES = 2 * 1024;
const MIN_FILL_TIME_MS = 1500;
const EMAIL_RE = /^[^\s@<>"'(),;:\\]+@[^\s@<>"'(),;:\\]+\.[^\s@<>"'(),;:\\]+$/;
const MODELS = ["Claude", "GPT", "Gemini", "Kimi", "DeepSeek", "GLM", "Qwen", "Mistral", "Llama", "Other"] as const;

const NO_CONFIRM_DOMAIN = /(^|\.)(example\.(com|net|org)|test|invalid|localhost|local|example)$/i;
const CONFIRM_ONCE_MS = 24 * 60 * 60_000;
const confirmedAt = new Map<string, number>();
function shouldConfirm(email: string): boolean {
  const domain = email.split("@").pop()?.toLowerCase() || "";
  if (!domain || NO_CONFIRM_DOMAIN.test(domain)) return false;
  const now = Date.now();
  if (confirmedAt.size > 5000) confirmedAt.clear();
  const last = confirmedAt.get(email.toLowerCase());
  if (last && now - last < CONFIRM_ONCE_MS) return false;
  confirmedAt.set(email.toLowerCase(), now);
  return true;
}

/* The same address within a day: accepted once (per warm server instance; the edge guard's shared
   counters cap the rest). */
const SEEN_MS = 24 * 60 * 60_000;
const seenAt = new Map<string, number>();
function seenRecently(email: string): boolean {
  const key = email.toLowerCase();
  const now = Date.now();
  if (seenAt.size > 10000) seenAt.clear();
  const last = seenAt.get(key);
  if (last && now - last < SEEN_MS) return true;
  seenAt.set(key, now);
  return false;
}

function notificationHTML(email: string, models: string[], where: string): string {
  const ts = new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><title>Kryex Pass waitlist</title></head>
<body style="margin:0;padding:0;background:#06070A;font-family:Inter,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06070A;padding:40px 20px;"><tr><td align="center">
    <table width="520" cellpadding="0" cellspacing="0" style="background:#0F1116;border-radius:14px;overflow:hidden;">
      <tr><td style="padding:22px 32px;border-bottom:1px solid #1A1D25;">
        <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#2E90FF;">Kryex Pass waitlist</p>
        <h1 style="margin:6px 0 0;font-size:18px;font-weight:700;color:#F3F5F9;"><a href="mailto:${email}" style="color:#F3F5F9;text-decoration:none;">${email}</a></h1>
      </td></tr>
      <tr><td style="padding:24px 32px;">
        <p style="margin:0 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#7A8090;">Models they'd use most</p>
        <p style="margin:0 0 18px;font-size:14px;color:#F3F5F9;">${models.length ? models.join(", ") : "Not answered"}</p>
        ${where ? `<p style="margin:0 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#7A8090;">Approximate location</p><p style="margin:0 0 18px;font-size:14px;color:#F3F5F9;">${where}</p>` : ""}
        <p style="margin:8px 0 0;font-size:11px;color:#545A69;">Signed up: ${ts} IST</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}

function confirmationHTML(): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /><title>You're on the Kryex Pass waitlist</title></head>
<body style="margin:0;padding:0;background:#06070A;font-family:Inter,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06070A;padding:48px 20px;"><tr><td align="center">
    <table width="560" cellpadding="0" cellspacing="0" style="background:#0F1116;border-radius:16px;overflow:hidden;">
      <tr><td style="padding:36px 44px 8px;">
        <div style="display:inline-block;background:#F3F5F9;border-radius:8px;padding:10px 14px;margin:0 0 28px;line-height:0;">
          <img src="https://www.kryexlabs.com/kryex-logo.png" alt="Kryex Labs" width="110" style="display:block;height:auto;" />
        </div>
        <h1 style="margin:0 0 8px;font-size:26px;font-weight:700;color:#F3F5F9;line-height:1.2;letter-spacing:-0.01em;">You're on the list.</h1>
        <p style="margin:20px 0 16px;font-size:14.5px;color:#B2B7C2;line-height:1.75;">
          Thanks for joining the Kryex Pass waitlist. Kryex Pass is one pass for every model in Kryex Code:
          pay Kryex once, use Claude, GPT, Gemini, Kimi, DeepSeek, GLM and more, with no API keys and one bill.
        </p>
        <p style="margin:0 0 16px;font-size:14.5px;color:#B2B7C2;line-height:1.75;">
          We'll email you when it opens. Until then, Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 are included free in
          <a href="https://www.kryexlabs.com/download" style="color:#2E90FF;text-decoration:none;">Kryex Code</a>.
        </p>
        <div style="height:1px;background:#1A1D25;margin:28px 0;"></div>
        <p style="margin:0 0 3px;font-size:14.5px;font-weight:700;color:#F3F5F9;">— The Kryex Labs team</p>
        <p style="margin:8px 0 32px;font-size:12px;color:#545A69;">You're receiving this because this address was entered on kryexlabs.com. If that wasn't you, ignore this email and you won't hear from us.</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}

export async function POST(req: NextRequest) {
  try {
    const limited = checkRateLimit("pass-waitlist", req, RATE_POLICY);
    if (!limited.ok) return tooManyRequests(limited.retryAfterSec, { error: "Too many tries from this connection. Please wait a few minutes and try again." });

    const parsed = await readJsonBody(req, MAX_BODY_BYTES);
    if (!parsed.ok) return NextResponse.json({ error: "Malformed request." }, { status: parsed.status });
    const { website, loadedAt } = parsed.body;
    const email = typeof parsed.body.email === "string" ? parsed.body.email.trim() : "";
    const models = Array.isArray(parsed.body.models)
      ? MODELS.filter((m) => (parsed.body.models as unknown[]).includes(m))
      : [];

    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    // Bots: a filled honeypot or an instant submit gets a quiet success and no email.
    if ((typeof website === "string" && website.trim()) ||
        (typeof loadedAt === "number" && Date.now() - loadedAt < MIN_FILL_TIME_MS)) {
      return NextResponse.json({ ok: true });
    }
    if (!isMailConfigured()) {
      logError("pass-waitlist: SMTP_PASSWORD not set");
      return NextResponse.json({ error: "The waitlist isn't available right now. Please try again later." }, { status: 503 });
    }

    // One signup per address a day: a repeat gets the same friendly answer and sends nothing (no inbox
    // flooding with one address, no confirmation spam to someone else's).
    if (seenRecently(email)) return NextResponse.json({ ok: true, already: true });

    const safeEmail = escapeHtml(email);
    const city = req.headers.get("x-vercel-ip-city");
    const country = req.headers.get("x-vercel-ip-country");
    const where = escapeHtml([city ? decodeURIComponent(city) : "", country || ""].filter(Boolean).join(", ")).slice(0, 120);
    const confirm = shouldConfirm(email);

    // SMTP takes seconds; the visitor shouldn't wait for it. Answer now, send right after the response
    // (Next's after(): the function stays alive until this finishes), retrying a failed send once.
    after(async () => {
      const transporter = makeTransporter();
      const send = async (opts: Parameters<typeof transporter.sendMail>[0], what: string) => {
        for (let attempt = 1; attempt <= 2; attempt++) {
          try { await transporter.sendMail(opts); return; } catch (e) {
            if (attempt === 2) logError(`pass-waitlist: ${what} failed twice`, e);
            else await new Promise((r) => setTimeout(r, 1500));
          }
        }
      };
      await send({
        from: MAIL_FROM, to: MAIL_ADDRESS, replyTo: email,
        subject: `New Kryex Pass waitlist signup: ${email}`,
        html: notificationHTML(safeEmail, models, where),
      }, "notification");
      if (confirm) {
        await send({
          from: MAIL_FROM, to: email,
          subject: "You're on the Kryex Pass waitlist",
          html: confirmationHTML(),
        }, "confirmation");
      }
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    logError("pass-waitlist", e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
