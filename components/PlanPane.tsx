"use client";

import * as I from "./Icons";
import type { Cell } from "./workflows";

/* Plan Mode's own dock pane — ported from the real app's #plan-panel:
   opens the moment the agent calls submit_plan (same trigger AgentWindow
   already uses for the Browser pane once a workflow reaches its `url`
   step), not a toggle a visitor has to find. "‹ All plans" and the
   comment note are real copy from the app — this demo has only ever one
   plan per run, so the back link has nothing to navigate to here and is
   shown inert, same as the window controls in the titlebar. */

type PlanCell = Extract<Cell, { k: "plan" }>;

export default function PlanPane({ plan, onClose }: { plan: PlanCell; onClose: () => void }) {
  return (
    <div className="kx-pane kx-pane-plan">
      <div className="kx-pane-head">
        <span className="kx-pane-title"><I.List className="ico ico-sm" /> Plan</span>
        <span className="kx-spacer" />
        <span className="kx-icon-btn"><I.Expand className="ico ico-sm" /></span>
        <button type="button" className="kx-icon-btn" onClick={onClose} title="Close">
          <I.X className="ico ico-sm" />
        </button>
      </div>
      <div className="kx-pane-body kx-plan-body">
        <div className="kx-plan-top">
          <span className="kx-plan-all"><I.ArrowLeft className="ico ico-xs" /> All plans</span>
          <p className="kx-plan-hint">
            You can comment on the plan in Plan mode, or when Kryex asks you to approve it.
          </p>
        </div>

        <h4 className="kx-plan-title">{plan.title}</h4>

        <div className="kx-plan-section-label">Context</div>
        <p className="kx-plan-context">{plan.context}</p>

        <div className="kx-plan-section-label">Steps</div>
        <ol className="kx-plan-steps">
          {plan.steps.map((s, i) => (
            <li className="kx-plan-step" key={s.title}>
              <span className="kx-plan-step-n">{i + 1}</span>
              <div className="kx-plan-step-body">
                <div className="kx-plan-step-title">{s.title}</div>
                <div className="kx-plan-field">
                  <span className="kx-plan-field-k">Description</span>
                  <span className="kx-plan-field-v">{s.desc}</span>
                </div>
                <div className="kx-plan-field">
                  <span className="kx-plan-field-k">Action</span>
                  <span className="kx-plan-field-v">{s.action}</span>
                </div>
                {s.file && (
                  <div className="kx-plan-field">
                    <span className="kx-plan-field-k">File</span>
                    <span className="kx-plan-field-v kx-plan-file">{s.file}</span>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
