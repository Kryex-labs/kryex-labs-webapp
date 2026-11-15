/* ═══════════════════════════════════════════════════════════════════════
   Two editions of the site, one set of pages.

   Individual — kryexlabs.com: Kryex Code on your own machine, free models,
   your own model. Enterprise — kryexlabs.com/enterprise: self-hosted or
   air-gapped, Kryex Admin, security. The switch in the nav (EditionSwitch)
   moves between them; both are real URLs, so a CISO can be sent straight
   to /enterprise and search engines index both.

   Pages that belong to one edition always show it. Shared pages (docs,
   blog, pricing, about...) show whichever edition the visitor last chose,
   remembered in localStorage. ═══════════════════════════════════════════ */

export type Edition = "individual" | "enterprise";

export const EDITION_HOME: Record<Edition, string> = { individual: "/", enterprise: "/enterprise" };
export const EDITION_KEY = "kx-edition";

const ENTERPRISE_PATHS = [
  "/enterprise", "/kryex-admin", "/security", "/demo",
  "/air-gapped-ai-coding-agent", "/on-premise-ai-coding-assistant", "/ai-coding-agent-governance",
  "/ai-agent-policy-enforcement", "/shadow-ai-coding-agents", "/mcp-server-security",
];
const INDIVIDUAL_PATHS = ["/", "/kryex-code", "/download", "/pass", "/web"];

const under = (path: string, base: string) => path === base || (base !== "/" && path.startsWith(base + "/"));

/* The edition a page belongs to, or null for a shared page. */
export function pageEdition(path: string): Edition | null {
  if (ENTERPRISE_PATHS.some((p) => under(path, p))) return "enterprise";
  if (INDIVIDUAL_PATHS.some((p) => under(path, p))) return "individual";
  return null;
}

export function rememberedEdition(): Edition | null {
  try {
    const v = localStorage.getItem(EDITION_KEY);
    return v === "individual" || v === "enterprise" ? v : null;
  } catch {
    return null;
  }
}

export function rememberEdition(e: Edition) {
  try {
    localStorage.setItem(EDITION_KEY, e);
  } catch {
    /* private mode: the switch still works, it just isn't remembered */
  }
}
