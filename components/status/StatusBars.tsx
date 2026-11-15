"use client";

import Link from "next/link";
import { useState } from "react";
import type { Day } from "@/lib/status";
import { fmtWhen } from "@/lib/status";

/* 90 days, one bar each, coloured by the worst thing that happened that day (probe failures or an incident).
   Hover or focus a bar to see the date, the uptime and any incidents, with links. */
const WORD: Record<string, string> = {
  operational: "No problems", degraded: "Degraded", partial_outage: "Partial outage",
  major_outage: "Major outage", maintenance: "Maintenance", none: "No data",
};

export default function StatusBars({ days, name }: { days: Day[]; name: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const d = open == null ? null : days[open];
  return (
    <div className="sp-bars-wrap" onMouseLeave={() => setOpen(null)}>
      <div className="sp-bars" role="list" aria-label={`${name}: the last ${days.length} days`}>
        {days.map((x, i) => (
          <button
            key={x.day}
            type="button"
            role="listitem"
            className={`sp-bar lv-${x.level}`}
            aria-label={`${fmtWhen(x.day, false)}: ${WORD[x.level]}${x.uptime != null ? `, ${x.uptime}% uptime` : ""}${x.incidents.length ? `, ${x.incidents.length} incident(s)` : ""}`}
            onMouseEnter={() => setOpen(i)}
            onFocus={() => setOpen(i)}
            onClick={() => setOpen(i)}
          />
        ))}
      </div>
      {d && (
        <div className="sp-tip" style={{ left: `${Math.min(Math.max((open! / (days.length - 1)) * 100, 12), 88)}%` }} role="status">
          <div className="sp-tip-date">{fmtWhen(d.day, false)}</div>
          <div className={`sp-tip-state lv-${d.level}`}>
            <span className="sp-dot" aria-hidden="true" />
            {WORD[d.level]}
            {d.uptime != null && <span className="sp-tip-up">{d.uptime}% uptime</span>}
          </div>
          {d.incidents.map((x) => (
            <Link key={x.id} className="sp-tip-inc" href={`/status/incidents/${x.id}`}>{x.title}</Link>
          ))}
        </div>
      )}
    </div>
  );
}
