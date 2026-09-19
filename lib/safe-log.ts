/* ═══════════════════════════════════════════════════════════════════════
   Server-side logging that cannot leak a credential.

   The API routes hold provider keys (MISTRAL_API_KEY, GROQ_API_KEY,
   ELEVENLABS_API_KEY) and the SMTP password in environment variables.
   Those are read only inside route handlers and never sent to the
   browser — but a raw `console.error(err)` can still print request
   details or an upstream error body into the hosting logs. Everything
   goes through here instead: only the error's name/code/message is kept
   (never the whole object, its headers, or its cause), the value of every
   secret-looking environment variable is masked wherever it appears, and
   anything shaped like a Bearer token or a provider key is masked too.
   Output is length-capped. ═════════════════════════════════════════════ */

const SECRET_NAME = /(KEY|SECRET|TOKEN|PASSWORD|PASS)$/i;
const TOKEN_SHAPES: [RegExp, string][] = [
  [/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [redacted]"],
  [/\b(?:gsk_|sk-|xi-)[A-Za-z0-9_-]{16,}/g, "[redacted]"],
  [/(xi-api-key["':\s=]+)[^\s"',}]+/gi, "$1[redacted]"],
];

function scrub(text: string): string {
  let out = text;
  for (const [name, value] of Object.entries(process.env)) {
    if (value && value.length >= 8 && SECRET_NAME.test(name)) out = out.split(value).join("[redacted]");
  }
  for (const [pattern, replacement] of TOKEN_SHAPES) out = out.replace(pattern, replacement);
  return out;
}

function describe(detail: unknown): string {
  if (detail === undefined) return "";
  if (detail instanceof Error) {
    const code = (detail as { code?: unknown }).code;
    return `${detail.name}${code ? ` [${String(code)}]` : ""}: ${detail.message}`;
  }
  if (typeof detail === "string") return detail;
  try {
    return JSON.stringify(detail);
  } catch {
    return String(detail);
  }
}

function format(detail: unknown): string {
  return scrub(describe(detail)).slice(0, 500);
}

export function logError(tag: string, detail?: unknown) {
  console.error(tag, format(detail));
}

export function logWarn(tag: string, detail?: unknown) {
  console.warn(tag, format(detail));
}
