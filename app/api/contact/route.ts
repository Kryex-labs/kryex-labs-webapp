import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, readJsonBody, tooManyRequests, windows } from "@/lib/rate-limit";
import { logError } from "@/lib/safe-log";
import { escapeHtml, makeTransporter } from "@/lib/mailer";

/* Demo-request / contact endpoint — real SMTP, not a stub, through the
   shared mailer in lib/mailer.ts (the Hostinger mailbox for
   deepak@kryexlabs.com). */

function buildConfirmationHTML(name: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /><title>We received your request — Kryex Labs</title></head>
<body style="margin:0;padding:0;background:#06070A;font-family:Inter,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06070A;padding:48px 20px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#0F1116;border-radius:16px;overflow:hidden;box-shadow:0 8px 40px rgba(0,0,0,0.4);">
        <tr><td style="height:3px;background:linear-gradient(90deg,#2E90FF 0%,#0A2460 100%);"></td></tr>
        <tr><td style="padding:36px 44px 8px;">
          <div style="display:inline-block;background:#F3F5F9;border-radius:8px;padding:10px 14px;margin:0 0 28px;line-height:0;">
            <img src="https://www.kryexlabs.com/kryex-logo.png" alt="Kryex Labs" width="110" style="display:block;height:auto;" />
          </div>
          <h1 style="margin:0 0 8px;font-size:26px;font-weight:700;color:#F3F5F9;line-height:1.2;letter-spacing:-0.01em;">Request received.</h1>
          <p style="margin:24px 0 16px;font-size:14.5px;color:#B2B7C2;line-height:1.75;">Hi ${name},</p>
          <p style="margin:0 0 16px;font-size:14.5px;color:#B2B7C2;line-height:1.75;">
            Thanks for reaching out about Kryex. Our team reviews every request and will get back to you
            <strong style="color:#F3F5F9;">within one business day.</strong>
          </p>
          <p style="margin:0 0 36px;font-size:14.5px;color:#B2B7C2;line-height:1.75;">
            In the meantime, the <a href="https://www.kryexlabs.com/docs" style="color:#2E90FF;text-decoration:none;">docs</a> cover the architecture end to end.
          </p>
          <div style="height:1px;background:#1A1D25;margin:0 0 28px;"></div>
          <p style="margin:0 0 3px;font-size:14.5px;font-weight:700;color:#F3F5F9;">— The Kryex Labs team</p>
          <p style="margin:8px 0 32px;"><a href="mailto:support@kryexlabs.com" style="font-size:13px;color:#2E90FF;text-decoration:none;">support@kryexlabs.com</a></p>
        </td></tr>
        <tr><td style="padding:24px 44px;border-top:1px solid #1A1D25;">
          <p style="margin:0;font-size:11px;color:#545A69;">© 2026 Kryex Labs. All rights reserved.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildNotificationHTML(name: string, email: string, company: string, message: string): string {
  const ts = new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>New demo request — Kryex Labs</title></head>
<body style="margin:0;padding:0;background:#06070A;font-family:Inter,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06070A;padding:40px 20px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" style="background:#0F1116;border-radius:14px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.4);">
        <tr><td style="padding:22px 32px;border-bottom:1px solid #1A1D25;">
          <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#2E90FF;">New demo request</p>
          <h1 style="margin:6px 0 0;font-size:18px;font-weight:700;color:#F3F5F9;">${name}</h1>
        </td></tr>
        <tr><td style="padding:28px 32px;">
          <p style="margin:0 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#7A8090;">Email</p>
          <p style="margin:0 0 18px;font-size:14px;"><a href="mailto:${email}" style="color:#2E90FF;text-decoration:none;">${email}</a></p>
          ${company ? `<p style="margin:0 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#7A8090;">Company</p><p style="margin:0 0 18px;font-size:14px;color:#F3F5F9;">${company}</p>` : ""}
          <p style="margin:0 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#7A8090;">Message</p>
          <p style="margin:6px 0 0;font-size:13.5px;color:#B2B7C2;line-height:1.7;white-space:pre-wrap;">${message}</p>
          <p style="margin:24px 0 0;font-size:11px;color:#545A69;">Received: ${ts}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/* ── Spam protection ───────────────────────────────────────────────────
   This route sends real mail through real SMTP credentials on every
   accepted request — nothing stood between it and a bot before this.
   Three layers, cheapest first:

   1. Honeypot (`website`): invisible to a real visitor, but a simple
      form-filling bot fills every field it finds. Any value here means
      drop it — silently, still returning success, so the bot gets no
      signal telling it which field to avoid next time.
   2. Elapsed time (`loadedAt`): a human takes at least a few seconds to
      read three labels and type into them. Sub-second submissions are
      scripted, not typed.
   3. Per-IP rate limit: an in-memory sliding window, not Redis — the
      honest limitation is that it resets on a cold serverless start and
      only holds per warm instance, so it's a real speed bump against a
      simple flood, not a guarantee against a determined attacker. Good
      enough for "bot hitting the endpoint in a loop"; a persistent
      attacker needs a real store, which isn't set up on this deploy. */
const MIN_FILL_TIME_MS = 2500;
const RATE_POLICY = { perIp: [{ max: 3, windowMs: 10 * 60_000 }, { max: 6, windowMs: 24 * 60 * 60_000 }], global: windows.perHour(40) };

/* The confirmation goes to whatever address was typed, from our own mailbox,
   so it is the part a bot could use to send mail to strangers. It is skipped
   for addresses that can't be real (RFC 2606 / test domains — the 1 Nov 2026
   scanner used example.com) and sent at most once a day per address. The
   notification to us is unaffected. */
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
const MAX_BODY_BYTES = 32 * 1024;

/* Every value below ends up inside an HTML email, and the confirmation is
   sent to whatever address the visitor typed — so unescaped input would
   let anyone put their own markup and links into a message that arrives
   from deepak@kryexlabs.com. Everything is escaped before it is placed in
   a template, and lengths/format are checked first. */
const LIMITS = { name: 120, email: 254, company: 160, message: 5000 };
const EMAIL_RE = /^[^\s@<>"'(),;:\\]+@[^\s@<>"'(),;:\\]+\.[^\s@<>"'(),;:\\]+$/;

function oneLine(value: string): string {
  let out = "";
  for (const ch of value) out += ch.charCodeAt(0) < 32 ? " " : ch;
  return out.replace(/ +/g, " ").trim();
}

export async function POST(req: NextRequest) {
  try {
    const limited = checkRateLimit("contact", req, RATE_POLICY);
    if (!limited.ok) {
      return tooManyRequests(limited.retryAfterSec, { error: "Too many requests. Try again in a few minutes." });
    }

    const parsed = await readJsonBody(req, MAX_BODY_BYTES);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.status === 413 ? "That message is too large." : "Malformed request." },
        { status: parsed.status },
      );
    }
    const { website, loadedAt } = parsed.body;
    const rawName = typeof parsed.body.name === "string" ? parsed.body.name.trim() : "";
    const rawEmail = typeof parsed.body.email === "string" ? parsed.body.email.trim() : "";
    const rawCompany = typeof parsed.body.company === "string" ? parsed.body.company.trim() : "";
    const rawMessage = typeof parsed.body.message === "string" ? parsed.body.message.trim() : "";

    if (!rawName || !rawEmail || !rawMessage) {
      return NextResponse.json({ error: "Name, email, and message are required." }, { status: 400 });
    }
    if (
      rawName.length > LIMITS.name ||
      rawEmail.length > LIMITS.email ||
      rawCompany.length > LIMITS.company ||
      rawMessage.length > LIMITS.message
    ) {
      return NextResponse.json({ error: "One of the fields is too long." }, { status: 400 });
    }
    if (!EMAIL_RE.test(rawEmail)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    const name = oneLine(rawName);
    const email = rawEmail;
    const company = oneLine(rawCompany);
    const message = rawMessage;

    /* Bot signals — accept the request (so the client's already-shown
       "sent" confirmation stays honest-looking) but never touch SMTP. */
    const isHoneypotFilled = typeof website === "string" && website.trim().length > 0;
    const submittedTooFast = typeof loadedAt === "number" && Date.now() - loadedAt < MIN_FILL_TIME_MS;
    if (isHoneypotFilled || submittedTooFast) {
      return NextResponse.json({ success: true });
    }

    const transport = makeTransporter();

    const confirm = shouldConfirm(email);
    const results = await Promise.allSettled([
      confirm
        ? transport.sendMail({
            from: '"Kryex Labs" <deepak@kryexlabs.com>',
            to: email,
            subject: "We received your request — Kryex Labs",
            html: buildConfirmationHTML(escapeHtml(name)),
          })
        : Promise.resolve(null),
      transport.sendMail({
        from: '"Kryex Labs" <deepak@kryexlabs.com>',
        to: "deepak@kryexlabs.com",
        subject: `New demo request from ${name}`,
        html: buildNotificationHTML(escapeHtml(name), escapeHtml(email), escapeHtml(company), escapeHtml(message)),
        replyTo: email,
      }),
    ]);

    results.forEach((r, i) => {
      if (r.status === "rejected") logError(`Email ${i === 0 ? "confirmation" : "notification"} failed:`, r.reason);
    });

    transport.close();
    return NextResponse.json({ success: true });
  } catch (err) {
    logError("Contact API error:", err);
    return NextResponse.json({ error: "Something went wrong. Email support@kryexlabs.com directly." }, { status: 500 });
  }
}
