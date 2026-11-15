"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Component } from "@/lib/status";
import { fmtWhen } from "@/lib/status";

/* The last 90 days of every system in one picture: a row per system, a square per day, months along the top,
   uptime at the end of each row. Hover, focus or tap a square for the day, its uptime and any incidents. */
const WORD: Record<string, string> = {
  operational: "No problems", degraded: "Degraded", partial_outage: "Partial outage",
  major_outage: "Major outage", maintenance: "Maintenance", none: "No data",
};

export default function StatusMatrix({ components }: { components: Component[] }) {
  const [at, setAt] = useState<{ row: number; col: number; x: number; y: number } | null>(null);
  const outer = useRef<HTMLDivElement>(null);
  // Where the tip goes: under the square, measured on screen, kept inside the card (the grid itself scrolls
  // sideways on phones, so the tip lives outside the scrolling area and is never clipped).
  const place = (row: number, col: number, el: HTMLElement) => {
    const o = outer.current?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (!o) return;
    const half = 150;
    const x = Math.min(Math.max(r.left + r.width / 2 - o.left, half), o.width - half);
    setAt({ row, col, x, y: r.bottom - o.top + 8 });
  };
  const days = components[0]?.days || [];
  // month labels where the month changes (the first column always gets one)
  const months = days.map((d, i) => {
    const m = new Date(d.day + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
    const prev = i ? new Date(days[i - 1].day + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) : "";
    return m !== prev ? m : "";
  });
  const cell = at ? components[at.row]?.days[at.col] : null;

  return (
    <div className="sm-outer" ref={outer} onMouseLeave={() => setAt(null)}>
    <div className="sm-scroll" onScroll={() => setAt(null)}>
      <div className="sm" style={{ ["--n" as string]: days.length }}>
        <div className="sm-row sm-months" aria-hidden="true">
          <span className="sm-name" />
          <span className="sm-cells">
            {months.map((m, i) => <span key={i} className="sm-month">{m}</span>)}
          </span>
          <span className="sm-up" />
        </div>
        {components.map((c, r) => (
          <div className="sm-row" key={c.id}>
            <span className="sm-name">{c.name}</span>
            <span className="sm-cells" role="list" aria-label={`${c.name}: the last ${c.days.length} days`}>
              {c.days.map((d, i) => (
                <button
                  key={d.day}
                  type="button"
                  role="listitem"
                  className={`sm-cell lv-${d.level}${d.incidents.length ? " has-inc" : ""}${at && at.row === r && at.col === i ? " on" : ""}`}
                  aria-label={`${c.name}, ${fmtWhen(d.day, false)}: ${WORD[d.level]}${d.uptime != null ? `, ${d.uptime}% uptime` : ""}${d.incidents.length ? `, ${d.incidents.length} incident(s)` : ""}`}
                  onMouseEnter={(e) => place(r, i, e.currentTarget)}
                  onFocus={(e) => place(r, i, e.currentTarget)}
                  onClick={(e) => place(r, i, e.currentTarget)}
                />
              ))}
            </span>
            <span className="sm-up">{c.uptime != null ? `${c.uptime}%` : "—"}</span>
          </div>
        ))}
      </div>
    </div>
        {cell && at && (
          <div className="sm-tip" role="status" style={{ top: at.y, left: at.x }}>
            <div className="sm-tip-date">{components[at.row].name} · {fmtWhen(cell.day, false)}</div>
            <div className={`sm-tip-state lv-${cell.level}`}>
              <span className="sp-dot" aria-hidden="true" />
              {WORD[cell.level]}
              {cell.uptime != null && <span className="sm-tip-up">{cell.uptime}% of checks passed</span>}
            </div>
            {cell.incidents.map((x) => (
              <Link key={x.id} className="sm-tip-inc" href={`/status/incidents/${x.id}`}>{x.title}</Link>
            ))}
          </div>
        )}
    </div>
  );
}
