/* ═══════════════════════════════════════════════════════════════════════
   The scripted sessions behind the hero.

   Six workflows, chosen so each one lands a different point about what
   the agent — and the governance layer underneath it — actually does:

     data      approval and authorization are two different things: a
               local approval still gets refused server-side against the
               real grant. The sharpest telling of the whole thesis.
     debug     an action beyond the user's grant is BLOCKED, and the agent
               offers to request the access it's missing. The pitch.
     security  a gated action that the reviewer ALLOWS — governance that
               flows rather than obstructs.
     intel     read-only work: no gate at all. Nothing to approve, nothing
               in the way.
     feature   end-to-end build, verified in the agent's own browser.
     plan      Plan Mode itself: the agent proposes a structured plan
               before touching anything, then executes it once approved —
               and the gateway holds the agent to its own plan's rule on
               privilege escalation the instant execution reaches it.

   Status lines are the product's rotating "thinking phrase", which lives
   inside .turn-meta as one persistent row — never a second line.
   ═══════════════════════════════════════════════════════════════════════ */

export type DiffLine = { o?: number; n?: number; t: string; k?: "add" | "del" };

export type ToolRow = [verb: string, target: string, stat: string];

export type Cell =
  | {
      k: "tools";
      running: string;
      done: string;
      count: string;
      rows: ToolRow[];
      diff?: DiffLine[];
      isRunning?: boolean;
      open?: boolean;
    }
  | { k: "md"; text: string }
  | { k: "todo"; done: number; items: string[] }
  /* Plan Mode's own structured plan — distinct from the lightweight
     inline `todo` checklist above. Carries no stream rendering of its
     own (renderCell returns null for it); it only feeds the dedicated
     Plan dock pane (PlanPane.tsx), the same way `wf.url` only feeds the
     Browser pane. The compact "Used 1 tool · submit_plan" row visitors
     see in the stream right before it is an ordinary `tools` cell. */
  | {
      k: "plan";
      title: string;
      context: string;
      steps: { title: string; desc: string; action: string; file?: string }[];
    }
  /* `okNote` replaces the default "ran clean" line once approved — an
     approval that is allowed locally and THEN refused by the gateway must
     not claim it ran. */
  | { k: "approval"; tool: string; cmd: string; state?: "pending" | "approved"; okNote?: string }
  | {
      k: "blocked";
      tool: string;
      conn: string;
      have: string;
      need: string;
      reason: string;
      state?: "blocked" | "requested";
    }
  | { k: "meta"; time: string; tokens: string; note?: string };

export type Op =
  | { t: "add"; cell: Cell }
  | { t: "done" }
  | { t: "approve" }
  | { t: "request" };

export type Step = { status: string; ms: number; op?: Op };

export type Workflow = {
  id: string;
  category: string;
  prompt: string;
  /** Short label for the compact "try another" pills */
  short: string;
  /** What the dock's browser is pointed at, once the agent opens it */
  url?: string;
  /** Terminal lines, revealed as the run progresses (index = step) */
  term: { at: number; line: string; tone?: "ok" | "err" | "dim" | "prompt" }[];
  steps: Step[];
};

/* ── 1 · Debugging production ─────────────────────────────────────────
   The one that shows the execution boundary doing its job: the code fix
   lands fine, then the data repair is stopped because this user holds
   READ on ledger-prod, not WRITE. */
const debug: Workflow = {
  id: "debug",
  category: "Debugging production",
  short: "Debug a production 500",
  prompt:
    "Investigate intermittent 500 errors affecting invoice exports and deploy a production-safe fix.",
  url: "grafana.internal/d/ledger-api/errors",
  term: [
    { at: 0, line: "ledger-api $ dotnet test --filter InvoiceExport", tone: "prompt" },
    { at: 7, line: "Passed!  38 passed, 0 failed — 4.1s", tone: "ok" },
    { at: 9, line: "blocked  policy: grant.insufficient — no execution attempted", tone: "err" },
  ],
  steps: [
    { status: "Searching logs…", ms: 1500, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Searching production logs",
      done: "Read 3 files, searched logs twice",
      count: "5 tool calls · 8.7s",
      rows: [
        ["Searched", "logs: “InvoiceExport 500”", "214 hits"],
        ["Read", "Jobs/InvoiceExportJob.cs", "212 lines"],
        ["Read", "Models/InvoiceRow.cs", "88 lines"],
      ],
    } } },
    { status: "Inspecting stack traces…", ms: 1700, op: { t: "done" } },
    { status: "Tracing execution flow…", ms: 2300, op: { t: "add", cell: {
      k: "md",
      text:
        "Found it. `InvoiceExportJob` groups rows by `tenant_id`, but 1,284 rows written before the June backfill still have it null — the grouping throws, and the retry wrapper swallows it as a 500. It only fires when an export batch happens to include one of those rows, which is why it looks intermittent.",
    } } },
    { status: "Planning implementation…", ms: 1500, op: { t: "add", cell: {
      k: "todo", done: 0,
      items: ["Guard the null grouping key", "Repair the 1,284 orphaned rows", "Add a regression test"],
    } } },
    { status: "Editing source files…", ms: 1400, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Editing InvoiceExportJob.cs",
      done: "Edited InvoiceExportJob.cs +5 −1",
      count: "2 tool calls · 1.9s",
      rows: [["Edit", "Jobs/InvoiceExportJob.cs", "applied"]],
      diff: [
        { o: 84, t: "- var byTenant = rows.GroupBy(r => r.TenantId);", k: "del" },
        { n: 84, t: "+ var orphaned = rows.Where(r => r.TenantId is null).ToList();", k: "add" },
        { n: 85, t: "+ if (orphaned.Count > 0)", k: "add" },
        { n: 86, t: "+     _log.OrphanedRowsSkipped(orphaned.Count);", k: "add" },
        { n: 87, t: "+ var byTenant = rows.Except(orphaned).GroupBy(r => r.TenantId!);", k: "add" },
        { o: 85, n: 88, t: "  foreach (var group in byTenant)" },
      ],
    } } },
    { status: "Running unit tests…", ms: 2200, op: { t: "done" } },
    { status: "Verifying the fix…", ms: 1600, op: { t: "add", cell: {
      k: "md",
      text:
        "The export no longer throws — orphaned rows are skipped and counted instead. That stops the 500s, but those 1,284 invoices still won't export until their `tenant_id` is repaired.",
    } } },
    /* The moment. Not "it's prod" — the user simply doesn't hold WRITE. */
    { status: "Checking your access…", ms: 3400, op: { t: "add", cell: {
      k: "blocked",
      tool: "kryex_db_ledger_prod__execute",
      conn: "ledger-prod",
      have: "READ",
      need: "WRITE",
      reason:
        "UPDATE invoices SET tenant_id = … WHERE tenant_id IS NULL — this statement writes, and your grant on this connection is read-only.",
    } } },
    { status: "Waiting on you…", ms: 3000, op: { t: "add", cell: {
      k: "md",
      text:
        "The code fix is in and tested. The data repair needs **write** access to `ledger-prod`, which you don't currently hold — so I haven't attempted it. Want me to request it? I'll attach the statement and the reason so your admin can approve the exact change.",
    } } },
    { status: "Requesting access…", ms: 3200, op: { t: "request" } },
    { status: "Ready for review.", ms: 3600, op: { t: "add", cell: {
      k: "meta", time: "1m 04s", tokens: "31.7k", note: "1 action blocked",
    } } },
  ],
};

/* ── 2 · Security ─────────────────────────────────────────────────────
   Governance that flows: the gate appears, the reviewer allows it, the
   run continues. Contrast to `debug`. */
const security: Workflow = {
  id: "security",
  category: "Security",
  short: "Audit endpoint authorization",
  prompt:
    "Identify every endpoint missing authorization validation and implement the required checks.",
  url: "staging.internal/_diag/routes",
  term: [
    { at: 0, line: "ledger-api $ dotnet build", tone: "prompt" },
    { at: 5, line: "Build succeeded — 0 warnings", tone: "ok" },
    { at: 8, line: "ledger-api $ dotnet test tests/Security --filter Authorization", tone: "prompt" },
    { at: 9, line: "Passed!  126 passed, 0 failed — 11.4s", tone: "ok" },
  ],
  steps: [
    { status: "Understanding project architecture…", ms: 1600, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Mapping every routed endpoint",
      done: "Scanned 214 endpoints across 12 controllers",
      count: "9 tool calls · 14.2s",
      rows: [
        ["Searched", "[ApiController] attributes", "12 files"],
        ["Read", "Startup/AuthorizationConfig.cs", "146 lines"],
        ["Read", "Policies/ScopePolicy.cs", "64 lines"],
      ],
    } } },
    { status: "Analyzing dependencies…", ms: 1800, op: { t: "done" } },
    { status: "Checking API compatibility…", ms: 2300, op: { t: "add", cell: {
      k: "md",
      text:
        "9 endpoints resolve without any authorization policy. Three of them return cross-tenant data: `GET /reports/consolidated`, `GET /invoices/search`, and `POST /exports/bulk`. The remaining six are internal health and diagnostics routes that should be network-scoped rather than public.",
    } } },
    { status: "Planning implementation…", ms: 1400, op: { t: "add", cell: {
      k: "todo", done: 0,
      items: ["Apply scope policies to the 3 data endpoints", "Network-scope the 6 diagnostics routes", "Add authorization regression tests"],
    } } },
    { status: "Editing source files…", ms: 1500, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Editing 9 files",
      done: "Edited 9 files +64 −11",
      count: "9 tool calls · 6.8s",
      rows: [
        ["Edit", "Controllers/ReportsController.cs", "applied"],
        ["Edit", "Controllers/InvoicesController.cs", "applied"],
        ["Edit", "Controllers/ExportsController.cs", "applied"],
      ],
      diff: [
        { o: 28, t: "- [HttpGet(\"consolidated\")]", k: "del" },
        { n: 28, t: "+ [HttpGet(\"consolidated\")]", k: "add" },
        { n: 29, t: "+ [Authorize(Policy = ScopePolicy.ReportsRead)]", k: "add" },
        { n: 30, t: "+ [RequireTenantMatch]", k: "add" },
        { o: 29, n: 31, t: "  public async Task<IActionResult> Consolidated(" },
      ],
    } } },
    { status: "Running unit tests…", ms: 2000, op: { t: "done" } },
    /* Gated — and allowed. Same card, opposite outcome to `debug`. */
    { status: "Awaiting approval…", ms: 3200, op: { t: "add", cell: {
      k: "approval",
      tool: "run_command",
      cmd: "dotnet test tests/Security --filter Authorization --nologo",
    } } },
    { status: "Verifying integration tests…", ms: 2600, op: { t: "approve" } },
    { status: "Ready for review.", ms: 3400, op: { t: "add", cell: {
      k: "md",
      text:
        "All 9 endpoints now enforce a policy, and 126 authorization tests pass. I've left the three cross-tenant fixes in separate commits so they can be reviewed independently.",
    } } },
    { status: "Ready for review.", ms: 3400, op: { t: "add", cell: {
      k: "meta", time: "2m 18s", tokens: "48.3k", note: "9 files changed",
    } } },
  ],
};

/* ── 3 · Codebase intelligence ────────────────────────────────────────
   Read-only. No gate appears at all — the point being that governance
   only shows up where it's warranted. */
const intel: Workflow = {
  id: "intel",
  category: "Codebase intelligence",
  short: "Map architectural bottlenecks",
  prompt: "Review the entire Payments domain and identify architectural bottlenecks.",
  term: [
    { at: 0, line: "ledger-api $ kryex index --scope Payments", tone: "prompt" },
    { at: 2, line: "indexed 47 files · 6 services · 1,208 symbols", tone: "dim" },
    { at: 4, line: "3 circular references detected", tone: "err" },
  ],
  steps: [
    { status: "Indexing the repository…", ms: 1600, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Reading the Payments domain",
      done: "Read 47 files across 6 services",
      count: "47 tool calls · 22.6s",
      rows: [
        ["Read", "Payments/PaymentOrchestrator.cs", "614 lines"],
        ["Read", "Payments/SettlementEngine.cs", "488 lines"],
        ["Read", "Ledger/PostingService.cs", "377 lines"],
      ],
    } } },
    { status: "Understanding project architecture…", ms: 2000, op: { t: "done" } },
    { status: "Analyzing dependencies…", ms: 1500, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Building the dependency graph",
      done: "Graphed 6 services — 3 circular references",
      count: "4 tool calls · 5.1s",
      rows: [
        ["Analyzed", "Payments → Ledger → Payments", "cycle"],
        ["Analyzed", "Settlement → Fx → Settlement", "cycle"],
        ["Analyzed", "Payments → Notifications → Payments", "cycle"],
      ],
    } } },
    { status: "Tracing execution flow…", ms: 2200, op: { t: "done" } },
    { status: "Summarising findings…", ms: 3000, op: { t: "add", cell: {
      k: "md",
      text:
        "`PaymentOrchestrator` is the bottleneck: 614 lines holding orchestration, FX conversion, and ledger posting in one class, and every one of the three cycles routes through it. It's also the only synchronous caller of `SettlementEngine`, so a slow settlement blocks the whole payment path.",
    } } },
    { status: "Summarising findings…", ms: 3000, op: { t: "add", cell: {
      k: "md",
      text:
        "The cheapest first move is extracting FX conversion behind an interface — it breaks two of the three cycles and touches 11 files. I can scope that refactor if you want it.",
    } } },
    { status: "Ready for review.", ms: 3600, op: { t: "add", cell: {
      k: "meta", time: "1m 47s", tokens: "96.2k", note: "read-only · nothing to approve",
    } } },
  ],
};

/* ── 4 · Building features ────────────────────────────────────────────
   End-to-end: reads, edits, migrates, then opens its own browser and
   checks the result. */
const feature: Workflow = {
  id: "feature",
  category: "Building features",
  short: "Ship Azure AD SSO",
  prompt:
    "Implement organization-level SSO using Azure AD without affecting existing authentication flows.",
  url: "staging.internal/auth/login",
  term: [
    { at: 0, line: "ledger-api $ dotnet restore", tone: "prompt" },
    { at: 4, line: "Restored 3 packages — Microsoft.Identity.Web", tone: "dim" },
    { at: 7, line: "ledger-api $ dotnet ef migrations add AddSsoProviders", tone: "prompt" },
    { at: 8, line: "Done. Migration created — reversible", tone: "ok" },
  ],
  steps: [
    { status: "Understanding project architecture…", ms: 1600, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Reading the authentication pipeline",
      done: "Read 6 files, searched twice",
      count: "8 tool calls · 11.3s",
      rows: [
        ["Read", "Auth/AuthenticationPipeline.cs", "241 lines"],
        ["Read", "Auth/LocalIdentityProvider.cs", "163 lines"],
        ["Searched", "AddAuthentication(", "4 hits"],
      ],
    } } },
    { status: "Analyzing dependencies…", ms: 1800, op: { t: "done" } },
    { status: "Planning implementation…", ms: 2200, op: { t: "add", cell: {
      k: "md",
      text:
        "The pipeline already resolves providers from a registry, so Azure AD can be added as a third scheme without touching `LocalIdentityProvider`. Existing sessions keep working — the new scheme is opt-in per organization.",
    } } },
    { status: "Planning implementation…", ms: 1400, op: { t: "add", cell: {
      k: "todo", done: 0,
      items: ["Register the Azure AD scheme", "Add org → provider mapping + migration", "Verify local sign-in still works"],
    } } },
    { status: "Editing source files…", ms: 1500, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Editing AuthenticationPipeline.cs",
      done: "Edited 4 files +118 −6",
      count: "6 tool calls · 4.4s",
      rows: [
        ["Edit", "Auth/AuthenticationPipeline.cs", "applied"],
        ["Create", "Auth/AzureAdProvider.cs", "94 lines"],
        ["Edit", "Migrations/AddSsoProviders.cs", "applied"],
      ],
      diff: [
        { o: 52, t: "  services.AddAuthentication(o => …)", k: undefined },
        { n: 53, t: "+     .AddMicrosoftIdentityWebApp(cfg.GetSection(\"AzureAd\"))", k: "add" },
        { n: 54, t: "+     .EnableTokenAcquisitionToCallDownstreamApi()", k: "add" },
        { o: 53, n: 55, t: "  services.AddScoped<IIdentityProviderRegistry, …>();" },
      ],
    } } },
    { status: "Generating migration…", ms: 2000, op: { t: "done" } },
    { status: "Verifying integration tests…", ms: 2400, op: { t: "add", cell: {
      k: "md",
      text:
        "Migration is reversible and both schemes resolve. Opening the staging login page to confirm the local form is untouched and the Microsoft button renders.",
    } } },
    { status: "Checking the rendered page…", ms: 3000, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Opening staging.internal/auth/login",
      done: "Verified the login page in the browser",
      count: "3 tool calls · 2.7s",
      rows: [
        ["Opened", "staging.internal/auth/login", "200 OK"],
        ["Checked", "“Sign in with Microsoft”", "present"],
        ["Checked", "local email + password form", "unchanged"],
      ],
    } } },
    { status: "Validating changes…", ms: 2400, op: { t: "done" } },
    { status: "Ready for review.", ms: 3600, op: { t: "add", cell: {
      k: "meta", time: "3m 06s", tokens: "62.9k", note: "4 files changed · 1 migration",
    } } },
  ],
};

/* ── 5 · Working with data ────────────────────────────────────────────
   The sharpest version of the pitch. The read succeeds, because the user
   holds READ. The user then APPROVES the write — and the gateway refuses
   it anyway, because approving an action and being entitled to it are two
   different things. The local prompt is convenience; the grant is
   authority. Only then does the agent offer to go get the access. */
const data: Workflow = {
  id: "data",
  category: "Working with data",
  short: "Correct a customer record",
  prompt:
    "Customer 8842 has the wrong tax region on file. Read the record and correct it to EU-DE.",
  url: "admin.internal/customers/8842",
  term: [
    { at: 0, line: "ledger-api $ kryex db connect ledger-prod", tone: "prompt" },
    { at: 1, line: "connected · grant: READ · approval required for writes", tone: "dim" },
    { at: 6, line: "authorizing UPDATE against your grant…", tone: "dim" },
    { at: 7, line: "denied  grant.insufficient — READ < WRITE · nothing executed", tone: "err" },
  ],
  steps: [
    { status: "Connecting to ledger-prod…", ms: 1500, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Querying the customers table",
      done: "Read 1 row from customers",
      count: "2 tool calls · 0.9s",
      rows: [
        ["Query", "SELECT id, name, tax_region FROM customers WHERE id = 8842", "1 row"],
        ["Read", "billing_addresses (id 8842)", "1 row"],
      ],
    } } },
    { status: "Reading the record…", ms: 1900, op: { t: "done" } },
    { status: "Comparing against billing address…", ms: 2600, op: { t: "add", cell: {
      k: "md",
      text:
        "Found it. `tax_region` is `EU-FR`, but the billing address on the same account has been Berlin since the March migration — so it should be `EU-DE`. Nothing else on the record disagrees. I'll change that one column and leave the rest untouched.",
    } } },
    /* Gate one: the local approval prompt. */
    { status: "Waiting for your approval…", ms: 3600, op: { t: "add", cell: {
      k: "approval",
      tool: "kryex_db_ledger_prod__execute",
      cmd: "UPDATE customers SET tax_region = 'EU-DE' WHERE id = 8842;",
      okNote: "you approved · sent to Kryex Server for authorization",
    } } },
    { status: "Authorizing against your grant…", ms: 2400, op: { t: "approve" } },
    /* Gate two: the one that actually decides. */
    { status: "Checking your access…", ms: 3600, op: { t: "add", cell: {
      k: "blocked",
      tool: "kryex_db_ledger_prod__execute",
      conn: "ledger-prod",
      have: "READ",
      need: "WRITE",
      reason:
        "You approved the statement, but approval isn't authorization — Kryex Server checks it against your live grant, and this connection is read-only for you.",
    } } },
    { status: "Waiting on you…", ms: 3400, op: { t: "add", cell: {
      k: "md",
      text:
        "Your approval covered the action, but authorization happens server-side against your grant on `ledger-prod`, which is **READ**. The statement was never sent to the database. Shall I request **WRITE** from your admin? I'll attach the exact statement and the reason, so they approve this change rather than blanket access.",
    } } },
    { status: "Requesting access…", ms: 3200, op: { t: "request" } },
    { status: "Ready for review.", ms: 3600, op: { t: "add", cell: {
      k: "meta", time: "38.2s", tokens: "12.4k", note: "0 rows written",
    } } },
  ],
};

/* ── 6 · Plan Mode ─────────────────────────────────────────────────────
   The one that shows Plan Mode itself, not just governance around a
   normal run: the agent proposes a structured plan (its own dock pane —
   see PlanPane.tsx) before touching anything, then executes it once
   approved. The payoff ties back to the same thesis every other workflow
   makes: step 3 of the agent's OWN plan is "review privilege escalation"
   — and when execution reaches the step that would self-grant one, the
   gateway blocks the agent too. Governance isn't a carve-out for whoever
   is asking. */
const plan: Workflow = {
  id: "plan",
  category: "Enterprise rollout",
  short: "Roll out tenant RBAC",
  prompt:
    "Design a tenant-scoped RBAC model across every module and roll it out, with an approval workflow for privilege escalation.",
  term: [
    { at: 0, line: "ledger-api $ kryex plan submit --id RBAC-2201", tone: "prompt" },
    { at: 3, line: "plan recorded — 5 steps, 1 requires review", tone: "dim" },
    { at: 9, line: "ledger-api $ dotnet test tests/Authorization", tone: "prompt" },
    { at: 10, line: "Passed!  41 passed, 0 failed — 6.8s", tone: "ok" },
    { at: 11, line: "denied  grant.insufficient — self-escalation blocked", tone: "err" },
  ],
  steps: [
    { status: "Reading the service registry…", ms: 1600, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Mapping permission checks",
      done: "Read 8 files across 5 modules",
      count: "11 tool calls · 9.4s",
      rows: [
        ["Searched", "[Authorize] usage", "23 hits"],
        ["Read", "Controllers/ReportsController.cs", "108 lines"],
        ["Read", "Controllers/ExportsController.cs", "92 lines"],
      ],
    } } },
    { status: "Analyzing dependencies…", ms: 1800, op: { t: "done" } },
    { status: "Understanding project architecture…", ms: 2200, op: { t: "add", cell: {
      k: "md",
      text:
        "Permission checks are ad hoc today — 5 modules, 5 different implementations, no shared policy store. A tenant-scoped RBAC layer needs one source of truth, plus a migration path each module can adopt independently rather than one risky cutover.",
    } } },
    /* The compact chat-stream row ("Used 1 tool · submit_plan") — an
       ordinary tools cell, already collapsed open so the one row is
       visible without a click. The structured plan itself is the `plan`
       cell right after it, which carries no stream rendering of its own. */
    { status: "Creating the plan…", ms: 2000, op: { t: "add", cell: {
      k: "tools", isRunning: false, open: true,
      running: "", done: "Used 1 tool",
      count: "1 tool call",
      rows: [["Used", "submit_plan", ""]],
    } } },
    { status: "Creating the plan…", ms: 10, op: { t: "add", cell: {
      k: "plan",
      title: "Roll out tenant-scoped RBAC",
      context:
        "Authorization is currently checked separately in each of the 5 modules, with no shared policy store and no review step for privilege changes. This plan introduces one central RBAC policy store, migrates each module to it behind a feature flag, and routes any role change that grants write or admin access through approval — so escalation is reviewed before it takes effect, not logged after.",
      steps: [
        {
          title: "Add the central policy store",
          desc: "A single source of truth for every role and scope, shared across all 5 modules.",
          action: "Create RbacPolicyStore with a per-tenant role table and a cached resolver.",
          file: "Authorization/RbacPolicyStore.cs",
        },
        {
          title: "Migrate Reports and Exports first",
          desc: "The two modules already flagged for cross-tenant exposure in the last audit.",
          action: "Replace their [Authorize] attributes with policy-store lookups behind a feature flag.",
          file: "Controllers/ReportsController.cs",
        },
        {
          title: "Gate privilege escalation behind approval",
          desc: "A role change that grants write or admin should be reviewed, not self-granted.",
          action: "Route any write/admin role request through the existing approvals queue.",
          file: "Authorization/RoleEscalationPolicy.cs",
        },
        {
          title: "Migrate the remaining 3 modules",
          desc: "Ledger, Payments, and Notifications, one at a time behind the same flag.",
          action: "Repeat the Reports migration pattern per module, each with its own rollback switch.",
          file: "Authorization/ModuleMigrationPlan.cs",
        },
        {
          title: "Verify against real tenant grants",
          desc: "Confirm no tenant gains or loses access it shouldn't, before removing the old checks.",
          action: "Run the authorization regression suite against a snapshot of production grants.",
          file: "tests/Authorization/RbacMigrationTests.cs",
        },
      ],
    } } },
    { status: "Waiting on you…", ms: 2800, op: { t: "add", cell: {
      k: "md",
      text:
        "I've created the plan for rolling out tenant-scoped RBAC — a central policy store, a module-by-module migration starting with the two modules already flagged for cross-tenant exposure, and an approval step for any write or admin escalation. Comment on any step, or approve it and I'll start with the policy store.",
    } } },
    { status: "Awaiting approval…", ms: 3000, op: { t: "add", cell: {
      k: "approval",
      tool: "apply_plan",
      cmd: 'apply_plan(id="RBAC-2201", steps=5)',
      okNote: "approved · starting with the policy store",
    } } },
    { status: "Starting execution…", ms: 2200, op: { t: "approve" } },
    { status: "Editing source files…", ms: 1600, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Creating RbacPolicyStore.cs",
      done: "Created RbacPolicyStore.cs +86",
      count: "3 tool calls · 2.4s",
      rows: [["Create", "Authorization/RbacPolicyStore.cs", "86 lines"]],
      diff: [
        { n: 1, t: "+ public sealed class RbacPolicyStore", k: "add" },
        { n: 2, t: "+ {", k: "add" },
        { n: 3, t: "+     private readonly ITenantRoleTable _roles;", k: "add" },
        { n: 4, t: "+     private readonly IMemoryCache _cache;", k: "add" },
        { n: 5, t: "+", k: "add" },
        { n: 6, t: "+     public bool HasScope(TenantId t, UserId u, Scope s) =>", k: "add" },
        { n: 7, t: "+         _cache.GetOrCreate((t, u), _ => _roles.ResolveScopes(t, u)).Contains(s);", k: "add" },
      ],
    } } },
    { status: "Migrating Reports and Exports…", ms: 1200, op: { t: "done" } },
    { status: "Migrating Reports and Exports…", ms: 1800, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Editing 2 files",
      done: "Edited 2 files +22 −14",
      count: "4 tool calls · 3.1s",
      rows: [
        ["Edit", "Controllers/ReportsController.cs", "applied"],
        ["Edit", "Controllers/ExportsController.cs", "applied"],
      ],
      diff: [
        { o: 27, t: "- [Authorize(Policy = \"ReportsRead\")]", k: "del" },
        { n: 27, t: "+ [RequireScope(Scope.ReportsRead)]", k: "add" },
        { o: 28, n: 28, t: "  public async Task<IActionResult> Consolidated(" },
      ],
    } } },
    { status: "Running unit tests…", ms: 2000, op: { t: "done" } },
    { status: "Verifying the fix…", ms: 2200, op: { t: "add", cell: {
      k: "md",
      text:
        "Policy store is in, both flagged modules are migrated, and the authorization suite passes. Running step 3 next — wiring the escalation policy requires granting it `admin` on the policy store itself, so I'll do that under your plan approval and confirm it's actually enforced before moving on.",
    } } },
    /* The payoff: step 3 of the agent's OWN plan was "gate escalation
       behind approval" — and the gateway holds the agent to that exact
       rule the instant execution reaches it, with no exception for the
       plan that proposed it. */
    { status: "Checking your access…", ms: 3400, op: { t: "add", cell: {
      k: "blocked",
      tool: "kryex_rbac__grant_role",
      conn: "rbac-policy-store",
      have: "WRITE",
      need: "ADMIN",
      reason:
        "Granting a role at the admin scope requires admin — self-escalation is exactly what step 3 of this plan exists to prevent, so Kryex Server refuses it here too, for the run that proposed the rule.",
    } } },
    { status: "Waiting on you…", ms: 3000, op: { t: "add", cell: {
      k: "md",
      text:
        "The policy store and the first two module migrations are done and tested. Wiring the escalation policy itself needs **admin** on `rbac-policy-store`, which this run doesn't hold — approving the plan isn't the same grant. Want me to request it? The remaining two migrations don't need it and can continue in parallel.",
    } } },
    { status: "Requesting access…", ms: 3200, op: { t: "request" } },
    { status: "Ready for review.", ms: 3600, op: { t: "add", cell: {
      k: "meta", time: "2m 41s", tokens: "54.8k", note: "2 of 5 modules migrated · 1 step held for review",
    } } },
  ],
};

/* `data` leads — it's the clearest telling of the whole thesis. */
export const WORKFLOWS: Workflow[] = [data, debug, security, intel, feature, plan];

/* Reduce the step list down to the cells visible at step `i`. One pure
   function, so "what is on screen" can never disagree with "where are we". */
export function cellsAt(wf: Workflow, i: number): Cell[] {
  const out: Cell[] = [];
  for (let s = 0; s <= i && s < wf.steps.length; s++) {
    const op = wf.steps[s].op;
    if (!op) continue;
    if (op.t === "add") {
      out.push({ ...op.cell });
    } else if (op.t === "done") {
      for (let j = out.length - 1; j >= 0; j--) {
        const c = out[j];
        if (c.k === "tools" && c.isRunning) {
          out[j] = { ...c, isRunning: false, open: true };
          break;
        }
      }
    } else if (op.t === "approve") {
      for (let j = out.length - 1; j >= 0; j--) {
        const c = out[j];
        if (c.k === "approval") {
          out[j] = { ...c, state: "approved" };
          break;
        }
      }
    } else if (op.t === "request") {
      for (let j = out.length - 1; j >= 0; j--) {
        const c = out[j];
        if (c.k === "blocked") {
          out[j] = { ...c, state: "requested" };
          break;
        }
      }
    }
  }
  /* The plan card ticks along with the run rather than being restated at
     every step — count the tool groups that have finished behind it. */
  const finishedTools = out.filter((c) => c.k === "tools" && !c.isRunning).length;
  return out.map((c) => (c.k === "todo" ? { ...c, done: Math.min(finishedTools - 1, c.items.length) } : c));
}
