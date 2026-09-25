import nodemailer from "nodemailer";

/* The one SMTP setup for every email this site sends (demo requests and
   download notifications) — the Hostinger mailbox for deepak@kryexlabs.com.
   Fresh transporter per request: pool:true caused silent failures under
   Next.js's request model in practice. The password comes from the
   SMTP_PASSWORD environment variable and is never sent to the browser. */
export const MAIL_ADDRESS = "deepak@kryexlabs.com";
export const MAIL_FROM = `"Kryex Labs" <${MAIL_ADDRESS}>`;

export function isMailConfigured(): boolean {
  return Boolean(process.env.SMTP_PASSWORD);
}

export function makeTransporter() {
  return nodemailer.createTransport({
    host: "smtp.hostinger.com",
    port: 465,
    secure: true,
    auth: {
      user: MAIL_ADDRESS,
      pass: process.env.SMTP_PASSWORD,
    },
  });
}

/* Everything that lands in an HTML email must pass through this first. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
