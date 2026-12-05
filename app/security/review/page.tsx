import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta, breadcrumbs } from "@/lib/seo";
import "../../product.css";
import "../../guide.css";
import "./review.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";
import JsonLd from "@/components/JsonLd";
import * as I from "@/components/Icons";

/* kryexlabs.com/security/review — the page a security reviewer works through: the questions a vendor
   questionnaire asks, answered from how Kryex is built. Every answer is already published elsewhere on
   the site (Security page components, Kryex Admin page, docs: grants-identity, model-gateway, the
   docs registry) or confirmed by the founders (2026-12-01: per-table rules, browser limits, offline shell
   policy; roadmap items). "Planned" means planned — never write a roadmap item as shipped.
   Enterprise edition (lib/edition.ts: /security/*). */

export const metadata: Metadata = pageMeta({
  title: "Security Review — Kryex Enterprise Answers for Your Questionnaire | Kryex",
  description:
    "The questions a security review asks about Kryex, answered from how it's built: deployment and data residency, architecture, authorization, credentials, MCP connectors, the desktop app, audit, identity and compliance.",
  path: "/security/review",
  card: "Everything your security review will ask, answered.",
  kicker: "Security review",
});

type QA = { q: string; a: React.ReactNode };
type Group = { id: string; title: string; items: QA[] };

const GROUPS: Group[] = [
  {
    id: "deployment",
    title: "Deployment and data residency",
    items: [
      { q: "Where does Kryex run?", a: "Kryex Code runs on each developer's machine. Kryex Server and Kryex Admin deploy in your own cloud account or a fully air-gapped network, and your administrators run all of it." },
      { q: "Does anything call out to Kryex Labs?", a: "Not in an air-gapped deployment. Licensing is validated by your own server, and Kryex keeps working with no dependency on Kryex Labs' infrastructure." },
      { q: "Where do our code, prompts and audit records live?", a: "In your infrastructure. Kryex Labs can't read them." },
      { q: "Which models does it use, and where does model traffic go?", a: "Only the models you connect: commercial providers or endpoints you host. In a self-hosted deployment, model traffic never touches Kryex Labs, and your providers bill you directly with no markup." },
    ],
  },
  {
    id: "architecture",
    title: "Architecture",
    items: [
      { q: "What are the components?", a: "Kryex Code, the agent, reads files, runs commands and proposes actions on the developer's machine. Kryex Server is the single, authoritative decision-maker for every governed action. Kryex Admin is the console where your organization sets who can do what." },
      { q: "Does the desktop app enforce its own policy?", a: "No. The desktop app never enforces policy on itself — every governed decision is made on Kryex Server, so a modified client can't grant itself anything." },
      { q: "How is traffic to the server protected?", a: "Every connection to Kryex Server is encrypted, and can't be silently redirected." },
    ],
  },
  {
    id: "authorization",
    title: "Authorization",
    items: [
      { q: "What is checked, and when?", a: "Every database query, MCP tool call and browser navigation is checked on Kryex Server against that person's permissions before it executes. Every command the agent proposes is checked against your company's command rules before it runs — on Kryex Server for every model call through it, so a blocked command never reaches the laptop." },
      { q: "What is the default?", a: "Deny. No configuration state ever defaults to permissive: the absence of a permission is a denial. Anything a classifier can't recognize — a SQL statement, a browser action, a URL — is treated as the highest-risk category." },
      { q: "How fine-grained is it?", a: "READ, WRITE and ADMIN per person and per system, and finer than the database: Allow, Ask or Block per table and per operation, with destructive statements kept admin-only if you choose." },
      { q: "Can a developer approve their own risky action?", a: "A developer can confirm an action, but never past their own access — someone with read access can't approve a write. Sensitive access can require an admin to approve the exact call, and no admin can approve their own request." },
      { q: "Are permissions cached?", a: "No. Suspension, quota and permission state are re-verified on the actual request, never trusted from a token issued earlier. Changes apply on the agent's next action." },
    ],
  },
  {
    id: "credentials",
    title: "Credentials and secrets",
    items: [
      { q: "Do credentials ever reach the developer's machine?", a: "No. Database passwords, model keys and connector tokens stay on Kryex Server, used only inside the backend process that executes the call. The agent sends which tool and which arguments, never a secret." },
      { q: "How are they stored?", a: "AES-GCM envelope encryption with a 256-bit data key per organization, wrapped by a master key and bound to the organization's ID. No API ever returns a credential, and even administrators see only its last few characters." },
    ],
  },
  {
    id: "connectors",
    title: "MCP and connectors",
    items: [
      { q: "How are new MCP tools handled?", a: "Every tool an MCP server exposes starts quarantined. An AI suggests READ, WRITE or ADMIN, a keyword floor stops it understating risk, and an admin decides. A tool whose definition changes goes back to quarantine." },
      { q: "Who can use a connected tool?", a: "Access is granted per person and per tool, default deny. Every MCP call runs from Kryex Server, so no connector token is ever placed on a laptop." },
    ],
  },
  {
    id: "desktop",
    title: "The desktop app",
    items: [
      { q: "How is the app hardened?", a: "Context isolation on, Node integration off, sandboxing on. The preload script exposes only a small, audited set of calls, not a general bridge to the operating system." },
      { q: "What contains the agent?", a: "Agent activity runs inside a boundary that holds even in the app's most permissive mode. Shell commands follow the Allow, Ask or Block rules you set per category, plus custom rules: Block is refused in every mode, Bypass included, and checked on Kryex Server for every model call through it, so a blocked command never reaches the device. Ask rules are confirmed under a signed device policy that holds even offline." },
      { q: "What can't it cover?", a: "A person's own API keys and local models never pass through Kryex Server — choose \"Kryex models only\" and turn personal keys off for the strictest setup. Command rules match the command text and aren't a shell parser; turning the terminal off is the only absolute guarantee. The policy covers the agent's terminal, not commands a person types in their own terminal. And credentials already on a laptop (a .env file, a logged-in cloud CLI) stay reachable through allowed commands — keep governed systems' credentials only on Kryex Server." },
      { q: "What about the browser?", a: "Pages the agent views run in their own isolated process, apart from the app and your files. You choose observe, interact or full control, and allowed domains are checked with the server before every navigation." },
    ],
  },
  {
    id: "audit",
    title: "Audit and monitoring",
    items: [
      { q: "What is recorded?", a: "Every allowed, held and refused decision, with the rule that made it. Each event is chained to the one before it, so any edit is detectable." },
      { q: "Can we review and export it?", a: "Replay any session as a timeline, filter the log, export to CSV, and deliver it to your own S3 or SIEM." },
      { q: "What is flagged?", a: "Several devices active on one account in a short window, physically implausible IP changes, a revoked device trying again (always highest severity), and unusual rates of blocked calls. These are signals for a person to review, never an automatic lockout." },
    ],
  },
  {
    id: "identity",
    title: "Identity and administration",
    items: [
      { q: "What is available today?", a: "Five built-in roles — Developer, Team admin, Policy admin, Auditor and Org admin — plus teams and groups, and a device list with one-click revoke." },
      { q: "SSO and SCIM?", a: <>SSO through Microsoft Entra ID and Okta (SAML / OIDC) and SCIM provisioning with group sync are <span className="sr-planned">planned</span>.</> },
    ],
  },
  {
    id: "compliance",
    title: "Compliance and disclosure",
    items: [
      { q: "Certifications?", a: <>SOC 2 Type I, ISO 27001, and HIPAA and FedRAMP paths are <span className="sr-planned">planned</span>. We&apos;ll tell you exactly where each stands when you ask.</> },
      { q: "How do we report a vulnerability?", a: <>Through our published policy: <Link href="/security/disclosure">Security disclosure</Link>.</> },
    ],
  },
];

export default function SecurityReviewPage() {
  return (
    <>
      <Nav />
      <main id="page-content" className="sr">
        <header className="pd-hero sr-hero">
          <div className="wrap">
            <div className="pd-hero-head">
              <span className="pd-kicker"><I.Shield className="ico" />Security review</span>
              <h1>
                Everything your security review will ask. <span className="pd-muted">Answered from how Kryex is built.</span>
              </h1>
              <p className="pd-lede">
                Kryex Code is the coding agent; Kryex Server decides every action before it runs; everything deploys
                inside your walls. Here is how each part works — and what is still on the roadmap.
              </p>
              <div className="pd-ctas">
                <Link className="btn btn-primary" href="/demo">Send us your questionnaire</Link>
                <Link className="btn btn-outline" href="/security">Security overview</Link>
              </div>
              <nav className="gd-toc sr-toc" aria-label="Topics">
                {GROUPS.map((g) => <a key={g.id} href={`#${g.id}`}>{g.title}</a>)}
              </nav>
            </div>
          </div>
        </header>

        {GROUPS.map((g) => (
          <section key={g.id} id={g.id} className="sr-group" aria-labelledby={`${g.id}-h`}>
            <div className="wrap sr-grid">
              <h2 id={`${g.id}-h`} className="sr-group-h">{g.title}</h2>
              <dl className="sr-list">
                {g.items.map((it) => (
                  <div className="sr-row" key={it.q}>
                    <dt>{it.q}</dt>
                    <dd>{it.a}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>
        ))}

        <section className="sr-close">
          <div className="wrap">
            <h2 className="pd-h2">Bring your questionnaire. <span className="pd-muted">We&apos;ll answer it against the architecture.</span></h2>
            <p className="pd-sub">
              We&apos;ll walk your team through the architecture and data flows, fill in your questionnaire, and show
              Kryex working against your own systems.
            </p>
            <div className="pd-ctas">
              <Link className="btn btn-primary" href="/demo">Request a security review</Link>
              <Link className="btn btn-outline" href="/enterprise">Kryex Enterprise</Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <AskAssistant pageLabel="Security review" />
      <JsonLd data={breadcrumbs([{ name: "Home", path: "/" }, { name: "Security", path: "/security" }, { name: "Security review", path: "/security/review" }])} />
    </>
  );
}
