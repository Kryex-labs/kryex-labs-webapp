"use client";

import { useState } from "react";
import * as TI from "../ToolIcons";
import * as BI from "../BrandIcons";

/* ═══════════════════════════════════════════════════════════════════════
   Kryex Admin — a faithful replica of the real console (kryex-admin),
   in its dark theme. The shell is copied from app/shell.jsx +
   app/globals.css: the same sidebar sections and order, the same stroke
   icons (NAV_ICONS, verbatim paths), the same active-item treatment
   (tinted row + 3px left bar), the same 56px top bar with Search ⌘K,
   theme toggle and account chip. Each page body follows the real page's
   layout and copy (Inbox, Organization chart, Connections, Connectors,
   Kryex Code, Audit log). Only the data is example data: people, emails,
   counts and timestamps are illustrative, never a real tenant's.
   Styles: app/product.css (.ka-*).
   ═══════════════════════════════════════════════════════════════════════ */

type Page = "dashboard" | "inbox" | "organization" | "connections" | "connectors" | "code" | "audit";

const S = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

/* Verbatim from kryex-admin app/shell.jsx NAV_ICONS. */
const ICON: Record<string, React.ReactElement> = {
  dashboard: <svg {...S}><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>,
  inbox: <svg {...S}><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></svg>,
  usage: <svg {...S}><path d="M3 20h18" /><path d="M5 16l4-4 3 2 5-6 3 3" /></svg>,
  organization: <svg {...S}><rect x="9" y="2" width="6" height="5" rx="1" /><rect x="2" y="17" width="6" height="5" rx="1" /><rect x="16" y="17" width="6" height="5" rx="1" /><path d="M12 7v4M5 17v-3h14v3" /></svg>,
  admins: <svg {...S}><path d="M12 2l8 4v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10V6l8-4z" /><circle cx="12" cy="10" r="2.5" /><path d="M8.5 17c.6-2 2-3 3.5-3s2.9 1 3.5 3" /></svg>,
  groups: <svg {...S}><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.6-3 2.9-4.8 5.5-4.8s4.9 1.8 5.5 4.8" /><circle cx="17" cy="9" r="2.6" /><path d="M16 14.4c2.3.1 4 1.6 4.5 4.1" /></svg>,
  connections: <svg {...S}><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5" /><path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" /></svg>,
  mcp: <svg {...S}><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M9 9h.01M9 15h.01M15 9l-.01 0M15 15l-.01 0" /><path d="M9 12h6" /></svg>,
  connectors: <svg {...S}><path d="M9 2v5M15 2v5" /><path d="M6 7h12v4a6 6 0 0 1-12 0V7z" /><path d="M12 17v5" /></svg>,
  code: <svg {...S}><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></svg>,
  security: <svg {...S}><path d="M12 2l8 4v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10V6l8-4z" /><path d="M9 12l2 2 4-4" /></svg>,
  audit: <svg {...S}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="15" y2="17" /></svg>,
  users: <svg {...S}><circle cx="9" cy="7" r="4" /><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2" /><circle cx="19" cy="7" r="3" /><path d="M22 21v-1.5a3 3 0 0 0-2.5-2.96" /></svg>,
  models: <svg {...S}><path d="M12 2L2 7l10 5 10-5-10-5z" /><path d="M2 17l10 5 10-5" /><path d="M2 12l10 5 10-5" /></svg>,
  quotas: <svg {...S}><line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" /><line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" /><line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" /><line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" /></svg>,
};

const NAV: { section: string | null; items: { label: string; icon: string; page?: Page; badge?: string }[] }[] = [
  { section: null, items: [{ label: "Dashboard", icon: "dashboard", page: "dashboard" }, { label: "Inbox", icon: "inbox", page: "inbox", badge: "1" }, { label: "Usage", icon: "usage" }] },
  {
    section: "Governance",
    items: [
      { label: "Organization", icon: "organization", page: "organization" },
      { label: "Admins", icon: "admins" },
      { label: "Groups", icon: "groups" },
      { label: "Connections", icon: "connections", page: "connections" },
      { label: "MCP Servers", icon: "mcp" },
      { label: "Connectors", icon: "connectors", page: "connectors" },
      { label: "Kryex Code", icon: "code", page: "code" },
      { label: "Security", icon: "security" },
      { label: "Audit log", icon: "audit", page: "audit" },
    ],
  },
  { section: "Model gateway", items: [{ label: "Users", icon: "users" }, { label: "LLM config", icon: "models" }, { label: "Access & quotas", icon: "quotas" }] },
];

const TITLE: Record<Page, string> = {
  dashboard: "Dashboard", inbox: "Inbox", organization: "Organization", connections: "Connections",
  connectors: "Connectors", code: "Kryex Code", audit: "Audit log",
};

const Chev = () => <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>;
const SearchIco = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>;
const Refresh = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" /></svg>;

function Head({ title, sub, right }: { title: string; sub: string; right?: React.ReactNode }) {
  return (
    <div className="ka-head">
      <div>
        <div className="ka-h1">{title}</div>
        <div className="ka-sub">{sub}</div>
      </div>
      {right && <div className="ka-head-r">{right}</div>}
    </div>
  );
}

function Drop({ k, v, n }: { k: string; v: string; n?: string }) {
  return <span className="ka-drop">{k} <b>{v}</b>{n && <i>{n}</i>} <Chev /></span>;
}

/* ── pages ───────────────────────────────────────────────────────── */

const BARS = [38, 52, 44, 61, 58, 72, 49, 66, 80, 63, 70, 88, 76, 92];

function Dashboard() {
  return (
    <>
      <div className="ka-tiles four">
        <div className="ka-tile"><span>Tokens · 7d</span><b>4.2M</b></div>
        <div className="ka-tile"><span>Tokens today</span><b>612k</b></div>
        <div className="ka-tile"><span>Active users</span><b>38</b></div>
        <div className="ka-tile"><span>Models live</span><b>6</b></div>
      </div>
      <div className="ka-card">
        <div className="ka-card-h">Gateway traffic · last 14 days</div>
        <div className="ka-chart" aria-hidden="true">{BARS.map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div>
      </div>
      <div className="ka-card">
        <div className="ka-card-h">Recent activity</div>
        <div className="ka-row"><span><b>dev-b</b> requested WRITE on <code>orders-db</code></span><span className="ka-loz yellow">Pending</span></div>
        <div className="ka-row"><span><b>admin</b> approved <code>transition_issue</code> once</span><span className="ka-loz green">Approved</span></div>
      </div>
    </>
  );
}

function Inbox() {
  return (
    <>
      <Head
        title="Inbox"
        sub="Everything that needs an admin, in one place. Open an item to see the full request, decide here, or go straight to the page it came from."
        right={<><span className="ka-btn">Mark updates as read</span><span className="ka-btn">Refresh</span></>}
      />
      <div className="ka-tiles four">
        <div className="ka-stat on"><span>Everything</span><b>1</b><em>waiting on an admin</em></div>
        <div className="ka-stat"><span>Needs your decision</span><b className="blue">1</b><em>agents paused</em></div>
        <div className="ka-stat"><span>Needs attention</span><b className="yellow">0</b><em>to fix or review</em></div>
        <div className="ka-stat"><span>For your information</span><b>12</b><em>12 new</em></div>
      </div>
      <div className="ka-card ka-filters">
        <span className="ka-search"><SearchIco />Search person, connection, SQL</span>
        <Drop k="Person" v="Anyone" /><Drop k="Team" v="Any team" /><Drop k="Role" v="Any role" />
        <Drop k="From" v="Anywhere" /><Drop k="Type" v="Any type" /><Drop k="Date" v="All time" />
        <span className="ka-count">13 of 13</span>
      </div>
      <div className="ka-inbox">
        <div className="ka-inbox-l">
          <div className="ka-sec-h"><b>Needs your decision</b><span className="ka-pill blue">1 waiting</span><em>Agents are paused until someone decides. Their conversation continues by itself.</em></div>
          <div className="ka-item">
            <span className="ka-dot" />
            <div className="ka-item-m">
              <div><span className="ka-loz grey">Access request</span></div>
              <div className="ka-item-t">WRITE access to orders-db — requested by dev-b</div>
              <div className="ka-item-s">&ldquo;Hotfix: bad price on order 43&rdquo;</div>
            </div>
            <div className="ka-item-r"><span>2m ago</span><span className="ka-btn sm">Open ›</span></div>
          </div>
          <div className="ka-sec-h"><b>Needs attention</b><span className="ka-pill yellow">0 open</span><em>Nothing is waiting on a decision, but something should be fixed or reviewed.</em></div>
          <div className="ka-empty">All clear.</div>
          <div className="ka-sec-h"><b>For your information</b><span className="ka-pill grey">12 new</span><em>Decisions and changes. Nothing to do.</em></div>
          <div className="ka-item">
            <span className="ka-dot" />
            <div className="ka-item-m">
              <div><span className="ka-loz grey">Access request</span> <span className="ka-red">Denied</span></div>
              <div className="ka-item-t">ADMIN access to ledger — denied by admin@acme.com</div>
            </div>
            <div className="ka-item-r"><span>3h ago</span><span className="ka-btn sm">Open ›</span></div>
          </div>
        </div>
        <div className="ka-inbox-r">Select an item to see the full request, who asked, and where it came from.</div>
      </div>
    </>
  );
}

const ORG_PEOPLE: [string, string][] = [
  ["admin", "#7a5b14"], ["dev.anita", "#7a5b14"], ["priya.n", "#6b4e16"], ["arun.k", "#7a5b14"],
  ["meera.s", "#1f6b5c"], ["dev.rahul", "#4d5a1c"], ["kiran.v", "#4b2d7a"], ["tara.m", "#2d4a7a"],
];

function Organization() {
  return (
    <>
      <Head
        title="Organization"
        sub="10 people · 2 teams · click anyone to manage their access"
        right={<><span className="ka-seg"><span>People</span><span className="on">Chart</span></span><span className="ka-btn">Refresh</span><span className="ka-btn">New team</span><span className="ka-btn">Invite developer</span></>}
      />
      <div className="ka-canvas">
        <span className="ka-search wide"><SearchIco />Find a person...</span>
        <div className="ka-org">
          <div className="ka-org-root">
            <div className="ka-org-h"><b>Default Organization</b><span>8 people · org</span></div>
            <div className="ka-org-grid">
              {ORG_PEOPLE.map(([n, c]) => (
                <span className="ka-person" key={n}><i style={{ background: c }}>{n[0].toUpperCase()}</i>{n}</span>
              ))}
            </div>
          </div>
          <div className="ka-org-lines" aria-hidden="true"><span /></div>
          <div className="ka-org-teams">
            <div className="ka-org-team"><div className="ka-org-h"><b><i className="g" />Payments team</b><span>1 person</span></div><span className="ka-person"><i style={{ background: "#7a5b14" }}>D</i>dev-b</span></div>
            <div className="ka-org-team"><div className="ka-org-h"><b><i className="y" />Platform team</b><span>1 person</span></div><span className="ka-person"><i style={{ background: "#7a3e14" }}>S</i>sam.lee</span></div>
          </div>
        </div>
        <div className="ka-zoom"><span>+</span><span>⤢</span></div>
      </div>
    </>
  );
}

type Mark = (p: { className?: string }) => React.ReactElement;
const DBS: { name: string; Mark: Mark; tile: string; color: string; kind: string; desc: string; people: string }[] = [
  { name: "orders-db", Mark: TI.PostgreSQL, tile: "#fff", color: "#336791", kind: "PostgreSQL · aws-0-ap-south-1", desc: "Production orders database", people: "4 people" },
  { name: "events", Mark: TI.MongoDB, tile: "#fff", color: "#47A248", kind: "MongoDB · atlas-cluster-0", desc: "Product event store", people: "6 people" },
  { name: "ledger", Mark: TI.CockroachDB, tile: "#fff", color: "#6933FF", kind: "CockroachDB · gcp-us-east1", desc: "Payments ledger", people: "2 people" },
  { name: "app-db", Mark: TI.MySQL, tile: "#fff", color: "#00758F", kind: "MySQL · rds-eu-west-1", desc: "Customer-facing app data", people: "5 people" },
  { name: "playground", Mark: TI.Supabase, tile: "#fff", color: "#3ECF8E", kind: "Supabase · aws-1-ap-northeast-1", desc: "Sandbox project for agent testing", people: "8 people" },
];
const PLATFORMS: { name: string; Mark: Mark; tile: string; color: string; kind: string; desc: string; people: string }[] = [
  { name: "analytics", Mark: TI.Databricks, tile: "#fff", color: "#FF3621", kind: "Databricks · SQL warehouse", desc: "Lakehouse for reporting", people: "3 people" },
  { name: "observability", Mark: TI.Datadog, tile: "#fff", color: "#632CA6", kind: "Datadog · us5", desc: "Metrics, logs and monitors", people: "7 people" },
];

function ConnCard({ name, Mark, tile, color, kind, desc, people, chip }: { name: string; Mark?: Mark; tile: string; color: string; kind: string; desc: string; people: string; chip: string }) {
  return (
    <div className="ka-conn">
      <span className="ka-logo" style={{ background: tile, color }}>{Mark && <Mark className="ka-logo-svg" />}</span>
      <div className="ka-conn-m">
        <div className="ka-conn-t"><b>{name}</b><span className="ka-pill green">Active</span></div>
        <div className="ka-conn-k">{kind}</div>
        <div className="ka-conn-d">{desc}</div>
        <div className="ka-conn-f"><span className="ka-tag">{chip}</span><span>{people}</span></div>
      </div>
    </div>
  );
}

const Globe = ({ className }: { className?: string }) => <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>;
const Mag = ({ className }: { className?: string }) => <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>;

function Connections() {
  return (
    <>
      <Head
        title="Connections"
        sub="Databases, data platforms and the agent's web tools. Credentials stay here, never on an engineer's machine, and every call is checked against access and your rules."
        right={<><span className="ka-btn"><Refresh />Refresh</span><span className="ka-btn">Add connection</span></>}
      />
      <div className="ka-filterbar">
        <span className="ka-search"><SearchIco />Search connections</span>
        <span className="ka-chip on">All <i>9</i></span><span className="ka-chip">Databases <i>5</i></span>
        <span className="ka-chip">Data platforms <i>2</i></span><span className="ka-chip">Web tools <i>2</i></span>
        <span className="ka-chip off">Needs attention <i>0</i></span>
      </div>
      <div className="ka-group-h">Databases <i>5</i></div>
      <div className="ka-grid3">{DBS.map((c) => <ConnCard key={c.name} {...c} chip="Shared credential" />)}</div>
      <div className="ka-group-h">Data platforms <i>2</i></div>
      <div className="ka-grid3">{PLATFORMS.map((c) => <ConnCard key={c.name} {...c} chip="Shared credential" />)}</div>
      <div className="ka-group-h">Web tools <i>2</i></div>
      <div className="ka-grid3">
        <ConnCard name="web-research" Mark={Mag} tile="#1d2b45" color="#6CB6FF" kind="Web Research · Built-in search" desc="Company-approved web research" people="12 people" chip="Built-in" />
        <ConnCard name="web-access" Mark={Globe} tile="#163a2a" color="#57AB5A" kind="Web Access · Allowlist · 13 domains" desc="Agent browser, allowlisted sites only" people="9 people" chip="Built-in" />
      </div>
    </>
  );
}

const CONNECTORS: { name: string; Mark?: Mark; color: string; desc: string; by: string }[] = [
  { name: "Atlassian", Mark: TI.Atlassian, color: "#2684FF", desc: "Work with Jira issues and Confluence pages", by: "by Atlassian · 32 tools" },
  { name: "GitHub", Mark: BI.GitHub, color: "#FFFFFF", desc: "Work with repositories, issues and pull requests", by: "by GitHub · 46 tools" },
  { name: "Notion", Mark: TI.Notion, color: "#FFFFFF", desc: "Read and update pages and databases", by: "by Notion" },
  { name: "Linear", Mark: TI.Linear, color: "#8B93F8", desc: "Work with issues, projects and cycles", by: "by Linear" },
  { name: "Sentry", Mark: TI.Sentry, color: "#FFFFFF", desc: "Look into errors and the events behind them", by: "by Sentry" },
  { name: "Vercel", Mark: TI.Vercel, color: "#FFFFFF", desc: "Check projects, deployments and their logs", by: "by Vercel" },
  { name: "Bitbucket", Mark: TI.Bitbucket, color: "#2684FF", desc: "Work with repositories and pull requests", by: "by Atlassian" },
  { name: "Supabase", Mark: TI.Supabase, color: "#3ECF8E", desc: "Work with projects, databases and functions", by: "by Supabase" },
  { name: "Asana", Mark: TI.Asana, color: "#F06A6A", desc: "Work with tasks and projects", by: "by Asana" },
  { name: "monday.com", color: "#FFFFFF", desc: "Work with boards and items", by: "by monday.com" },
  { name: "HubSpot", Mark: TI.HubSpot, color: "#FF7A59", desc: "Work with CRM records", by: "by HubSpot" },
];

function Connectors() {
  return (
    <>
      <Head
        title="Connectors"
        sub="Services people connect with their own account in Kryex Code — every call runs as that person. Open a connector to allow or turn it off for your organization, and to block individual tools."
        right={<div className="ka-stack"><span className="ka-search"><SearchIco />Search connectors</span><span className="ka-btn"><Refresh />Refresh</span></div>}
      />
      <div className="ka-grid3">
        {CONNECTORS.map(({ name, Mark, color, desc, by }) => (
          <div className="ka-conn" key={name}>
            <span className="ka-logo" style={{ background: "#0b0d10", color }}>
              {Mark ? <Mark className="ka-logo-svg" /> : <span className="ka-logo-word">m.</span>}
            </span>
            <div className="ka-conn-m">
              <div className="ka-conn-t"><b>{name}</b><span className="ka-pill green">Allowed</span></div>
              <div className="ka-conn-d">{desc}</div>
              <div className="ka-conn-k">{by}</div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

const LEVELS: [string, string][] = [
  ["No restriction", "Engineers pick any mode, Bypass included."],
  ["Plan only", "Read-only. The agent can't act."],
  ["Manual", "Every action asks first."],
  ["Accept edits", "File edits apply; commands ask."],
  ["Auto", "Most actions run; destructive ones ask."],
  ["Bypass", "Nothing asks."],
];
const CATS: { t: string; cmds: string[]; v: "Allow" | "Ask" | "Block" }[] = [
  { t: "Destructive file deletes", cmds: ["rm -rf", "del /s", "Remove-Item -Recurse"], v: "Block" },
  { t: "Git history rewrites", cmds: ["git push --force", "git reset --hard", "git clean -fdx"], v: "Ask" },
  { t: "Disk and system", cmds: ["format", "mkfs", "dd", "diskpart", "shutdown"], v: "Block" },
];

function CodePolicy() {
  return (
    <>
      <Head
        title="Kryex Code"
        sub="One policy for every engineer's agent. Changes reach running apps in seconds. Per-person rules are on each user's page and can only be stricter."
        right={<><span className="ka-live"><i />Live on 24 devices</span><span className="ka-btn"><Refresh />Refresh</span></>}
      />
      <div className="ka-card pad">
        <div className="ka-card-t"><b>How far the agent may go on its own</b><span>Every database and tool call is still checked by Kryex</span></div>
        <div className="ka-levels">
          {LEVELS.map(([t, d]) => (
            <div className={`ka-level ${t === "Manual" ? "on" : ""}`} key={t}>
              <b>{t}{t === "Manual" && <span className="ka-pill blue">Active</span>}</b>
              <span>{d}</span>
            </div>
          ))}
        </div>
        <div className="ka-lock">▸ Lock it on devices, even offline</div>
      </div>
      <div className="ka-card pad">
        <div className="ka-card-t">
          <div><b>Commands</b><div className="ka-sub small"><b>Ask</b> needs the engineer&apos;s OK every time. <b>Block</b> is refused. Both apply in every mode, Bypass included.</div></div>
          <span className="ka-toggle"><span><b>Block all shell commands</b><em>The only hard guarantee</em></span><i /></span>
        </div>
        <div className="ka-cats">
          {CATS.map((c) => (
            <div className="ka-cat" key={c.t}>
              <div><b>{c.t}</b><div className="ka-cmds">{c.cmds.map((x) => <code key={x}>{x}</code>)}</div></div>
              <span className="ka-segv">{(["Allow", "Ask", "Block"] as const).map((v) => <span key={v} className={v === c.v ? `on ${v.toLowerCase()}` : ""}>{v}</span>)}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

const EVENTS: [string, string, string, string][] = [
  ["2m ago", "dev-b@acme.com", "tool.decision", '{"tool":"orders_db.query","op_class":"WRITE","decision":"DENY"}'],
  ["3h ago", "admin@acme.com", "approval.decided", '{"kind":"access_request","approved":false,"resource":"ledger"}'],
  ["3h ago", "admin@acme.com", "org.assigned", "team_admin"],
  ["3h ago", "admin@acme.com", "scope.created", "Platform team"],
  ["5h ago", "admin@acme.com", "code_policy.updated", '{"level":"manual","denied":["git push --force"]}'],
];

function Audit() {
  return (
    <>
      <Head
        title="Audit log"
        sub="Every governed decision — access, grants, connections, tool calls — hash-chained and immutable."
        right={<><span className="ka-btn"><i className="ka-green-dot" />Live</span><span className="ka-btn">CSV</span><span className="ka-btn"><Refresh />Refresh</span></>}
      />
      <div className="ka-tiles four">
        <div className="ka-stat accent"><span>Events</span><b>500</b><em>most recent 500</em></div>
        <div className="ka-stat"><span>Tool decisions</span><b>214</b><em>agent calls evaluated by policy</em></div>
        <div className="ka-stat"><span>Denials</span><b className="red">12</b><em>blocked by policy</em></div>
        <div className="ka-stat"><span>Actors</span><b>37</b><em>29 agent · 8 admin</em></div>
      </div>
      <div className="ka-card">
        <div className="ka-card-h row"><span>Events</span><span className="ka-search"><SearchIco />Search kind, actor, session</span></div>
        <div className="ka-filters inner">
          <Drop k="Kind" v="All" n="500" /><Drop k="Actor" v="Any" n="500" /><Drop k="Outcome" v="Any" n="500" />
          <Drop k="Team" v="All teams" n="500" /><Drop k="User" v="All actors" n="500" /><Drop k="Date" v="All time" />
          <span className="ka-count">500 of 500</span>
        </div>
        <div className="ka-table">
          <div className="ka-tr th"><span className="blue">When ▾</span><span>Actor</span><span>Event</span><span>Detail</span></div>
          {EVENTS.map(([w, a, e, d], i) => (
            <div className="ka-tr" key={i}>
              <span className="muted">{w}</span>
              <span><span className={`ka-loz ${a.startsWith("admin") ? "green" : "blue"}`}>{a.startsWith("admin") ? "Admin" : "Agent"}</span> {a}</span>
              <span><span className={`ka-evt ${e === "approval.decided" ? "y" : e === "tool.decision" ? "r" : ""}`}>{e}</span></span>
              <span className="mono">{d}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

const PAGES: Record<Page, () => React.ReactElement> = {
  dashboard: Dashboard, inbox: Inbox, organization: Organization, connections: Connections,
  connectors: Connectors, code: CodePolicy, audit: Audit,
};

export default function AdminConsole() {
  const [page, setPage] = useState<Page>("dashboard");
  const Body = PAGES[page];
  return (
    <div className="mx-frame">
      <div className="ka-scroll">
        <div className="ka">
          <nav className="ka-side" aria-label="Console navigation (example)">
            <div className="ka-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/kryex-admin-mark.png" alt="" width={32} height={32} />
              <div>
                <div className="ka-brand-name">Kryex Admin</div>
                <div className="ka-brand-sub">KryexLabs · pilot console</div>
              </div>
            </div>
            <div className="ka-nav">
              {NAV.map((g, gi) => (
                <div className="ka-nav-group" key={gi}>
                  {g.section && <div className="ka-nav-sec">{g.section}</div>}
                  {g.items.map((it) =>
                    it.page ? (
                      <button
                        type="button"
                        key={it.label}
                        className={`ka-nav-a live ${page === it.page ? "active" : ""}`}
                        aria-pressed={page === it.page}
                        onClick={() => setPage(it.page!)}
                      >
                        {ICON[it.icon]}
                        {it.label}
                        {it.badge && <span className="ka-badge">{it.badge}</span>}
                      </button>
                    ) : (
                      <span className="ka-nav-a off" key={it.label} aria-disabled="true" title="Not included in this preview">{ICON[it.icon]}{it.label}</span>
                    ),
                  )}
                </div>
              ))}
            </div>
            <div className="ka-foot">admin@acme.com<br />Phase 1 · data plane: Kryex Cloud</div>
          </nav>
          <div className="ka-main">
            <div className="ka-top">
              <span className="ka-top-t">{TITLE[page]}</span>
              <span className="ka-top-r">
                <span className="ka-demo">Sample data</span>
                <span className="ka-searchpill"><SearchIco />Search <kbd>⌘K</kbd></span>
                <span className="ka-theme" aria-hidden="true">☀</span>
                <span className="ka-acct"><i>A</i>admin@acme.com <Chev /></span>
              </span>
            </div>
            <div className="ka-body" key={page}>
              <Body />
            </div>
          </div>
        </div>
      </div>
      <div className="mx-bar">
        <span className="mx-bar-note">Kryex Admin with sample data. Select any highlighted page to explore it.</span>
      </div>
    </div>
  );
}
