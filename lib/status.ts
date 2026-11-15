/* The status page's data (kryex-cloud app/status_page.py, GET /v1/status), read on the server and cached for 30 s.
   KRYEX_STATUS_API overrides where it comes from (a local server while developing); otherwise Kryex's live server. */

export type State = "operational" | "degraded" | "partial_outage" | "major_outage" | "maintenance";
export type Level = State | "none";
export type Update = { status: string; body: string; at: string };
export type Incident = {
  id: number; kind: "incident" | "maintenance"; title: string; impact: "none" | "minor" | "major" | "critical";
  status: string; components: string[]; component_names?: string[]; started_at: string; resolved_at: string | null;
  scheduled_for: string | null; scheduled_until: string | null; updates: Update[];
};
export type Day = { day: string; uptime: number | null; level: Level; incidents: { id: number; title: string }[] };
export type Component = { id: string; name: string; description: string; state: State; label: string; checked_at: string | null; uptime: number | null; days: Day[] };
export type Status = {
  generated_at: string; overall: { state: State; label: string }; components: Component[];
  active: Incident[]; maintenance: Incident[]; history: Incident[];
};

export const STATUS_API = (process.env.KRYEX_STATUS_API || process.env.KRYEX_API || "https://auth.kryexlabs.com").replace(/\/$/, "");

export async function getStatus(): Promise<Status | null> {
  try {
    const r = await fetch(`${STATUS_API}/v1/status`, { next: { revalidate: 30 }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    return (await r.json()) as Status;
  } catch {
    return null;
  }
}

export async function getIncident(id: string): Promise<Incident | null | "missing"> {
  if (!/^\d{1,12}$/.test(id)) return "missing";
  try {
    const r = await fetch(`${STATUS_API}/v1/status/incidents/${id}`, { next: { revalidate: 30 }, signal: AbortSignal.timeout(8000) });
    if (r.status === 404) return "missing";
    if (!r.ok) return null;
    return (await r.json()) as Incident;
  } catch {
    return null;
  }
}

export const STATUS_LABEL: Record<string, string> = {
  investigating: "Investigating", identified: "Identified", monitoring: "Monitoring", resolved: "Resolved",
  scheduled: "Scheduled", in_progress: "In progress", completed: "Completed",
};
export const STATE_LABEL: Record<State, string> = {
  operational: "Operational", degraded: "Degraded performance", partial_outage: "Partial outage",
  major_outage: "Major outage", maintenance: "Under maintenance",
};
export const IMPACT_LABEL: Record<string, string> = { none: "No impact", minor: "Minor", major: "Major", critical: "Critical" };

/* Dates in UTC, written out: "15 Nov 2026, 14:05 UTC". The page is cached and seen worldwide, so one clear zone. */
export function fmtWhen(iso: string | null | undefined, withTime = true): string {
  if (!iso) return "";
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  if (!withTime) return date;
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
  return `${date}, ${time} UTC`;
}

export function duration(from: string, to: string | null): string {
  const ms = (to ? new Date(to).getTime() : Date.now()) - new Date(from).getTime();
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}
