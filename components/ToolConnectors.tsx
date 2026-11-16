import Link from "next/link";
import * as I from "./Icons";
import * as BI from "./BrandIcons";
import * as TI from "./ToolIcons";

/* ═══════════════════════════════════════════════════════════════════════
   Home → connectors. Not a "we support X" logo wall: each tile is a real
   tool plus one job the agent does there when you hand it the work.
   Phrased as tasks, never as automatic triggers ("when CI fails"), since
   Kryex acts when asked rather than on provider events.

   Every named tool maps to something the product connects to today:
   the live personal connectors (GitHub, Bitbucket, Jira, Confluence,
   Linear, Asana, monday.com, Notion, Sentry, Vercel, HubSpot, Supabase),
   the admin console's governed connections (Postgres and MySQL families,
   Databricks, Datadog, the agent browser — SQL Server/Oracle are not
   supported, so they're not shown), and any other MCP server through
   custom OAuth. Marks are the official shapes, monochrome. Static and
   server-rendered: complete on first paint, hover only brightens. ═════ */

type Mark = (p: { className?: string }) => React.ReactElement;

/* Text mark for tools with no official shape in the icon set (monday.com):
   their own name, never a hand-drawn imitation of their logo. */
const Wordmark = (name: string): Mark => {
  const W = ({ className }: { className?: string }) => (
    <span className={`${className ?? ""} tcx-wordmark`}>{name}</span>
  );
  W.displayName = `Wordmark(${name})`;
  return W;
};
const Globe: Mark = ({ className }) => <I.Globe className={className} />;

/* The connectors the user confirmed are live, plus the governed data
   platforms and databases the admin console registers as connections.
   16 tiles = four even rows on desktop. */
const TILES: { name: string; marks: Mark[]; job: string; enterprise?: boolean }[] = [
  { name: "GitHub", marks: [BI.GitHub], job: "Open the pull request, then fix what the checks flag" },
  { name: "Bitbucket", marks: [TI.Bitbucket], job: "Work in your repos and raise the pull request" },
  { name: "Jira", marks: [TI.Jira], job: "Take a ticket, hand back a PR" },
  { name: "Confluence", marks: [TI.Confluence], job: "Build from the spec page" },
  { name: "Linear", marks: [TI.Linear], job: "Work an issue from assigned to merged" },
  { name: "Asana", marks: [TI.Asana], job: "Pick up a task and report back when it's done" },
  { name: "monday.com", marks: [Wordmark("monday.com")], job: "Turn a board item into finished work" },
  { name: "Notion", marks: [TI.Notion], job: "Implement straight from the doc" },
  { name: "Sentry", marks: [TI.Sentry], job: "Turn an error into a fix" },
  { name: "Vercel", marks: [TI.Vercel], job: "Check a deployment and fix what broke" },
  { name: "HubSpot", marks: [TI.HubSpot], job: "Build against your CRM data" },
  { name: "Supabase", marks: [TI.Supabase], job: "Work on your project's database and functions" },
  { name: "Postgres · MySQL", marks: [TI.PostgreSQL, TI.MySQL], job: "Query and fix data, only as far as your grant allows", enterprise: true },
  { name: "Databricks", marks: [TI.Databricks], job: "Query your lakehouse under a live grant", enterprise: true },
  { name: "Datadog", marks: [TI.Datadog], job: "Investigate an alert from your metrics and logs", enterprise: true },
  { name: "Browser", marks: [Globe], job: "Test the change in a real browser, inside your domain policy" },
];

/* Examples only for the custom-MCP tile: anything with an MCP server can be
   connected this way; no specific workflow is claimed for these. */
const ANY_MCP: { name: string; Mark: Mark }[] = [
  { name: "Snowflake", Mark: TI.Snowflake },
  { name: "Grafana", Mark: TI.Grafana },
  { name: "GitLab", Mark: TI.GitLab },
  { name: "Figma", Mark: TI.Figma },
];

/* Individual edition: the personal connectors only, without the admin
   console's governed data systems (databases, Databricks, Datadog) or the
   grants/approvals language, which is about an organization's setup. */
export default function ToolConnectors({ edition = "enterprise" }: { edition?: "individual" | "enterprise" }) {
  const individual = edition === "individual";
  const tiles = TILES.filter((t) => !(individual && t.enterprise));
  return (
    <section className="tcx" id="connectors">
      <div className="wrap">
        <div className="tcx-head">
          <span className="tcx-eyebrow">Connectors</span>
          <h2>
            {individual ? "Connect the tools you already use." : "Connect anything."}
            <br />
            <span className="tcx-muted">
              {individual ? "Connect once — Kryex Code works across all of them." : "Every connection governed, inside your walls."}
            </span>
          </h2>
        </div>

        <div className="tcx-grid">
          {tiles.map((t) => (
            <div className="tcx-tile" key={t.name}>
              <span className="tcx-marks" aria-hidden="true">
                {t.marks.map((M, i) => (
                  <M className="tcx-mark" key={i} />
                ))}
              </span>
              <span className="tcx-name">{t.name}</span>
              <span className="tcx-job">
                {individual && t.name === "Browser" ? "Test the change in a real browser" : t.job}
              </span>
            </div>
          ))}

          <div className="tcx-tile tcx-any">
            <div className="tcx-any-text">
              <span className="tcx-any-k">
                <I.Server className="ico ico-sm" />
                Any MCP server, your own sign-in
              </span>
              <span className="tcx-job">
                Connect anything that speaks MCP, with your own OAuth app and your own redirect URL.
                {!individual && " Every new tool lands quarantined until an admin approves it."}
              </span>
            </div>
            <div className="tcx-any-marks" aria-label={`For example: ${ANY_MCP.map((m) => m.name).join(", ")}`}>
              {ANY_MCP.map(({ name, Mark }) => (
                <span className="tcx-any-mark" key={name} title={name}>
                  <Mark className="tcx-mark" />
                </span>
              ))}
              <span className="tcx-any-more">and your in-house services</span>
            </div>
          </div>
        </div>

        {!individual && (
          <p className="tcx-note">
            Every connector runs through the same grants, approvals and audit log.{" "}
            <Link href="/docs/en/mcp-connectors">
              How connectors are secured <I.ArrowRight className="ico ico-xs" />
            </Link>
          </p>
        )}
      </div>
    </section>
  );
}
