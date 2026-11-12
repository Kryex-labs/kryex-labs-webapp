(()=>{const n=(e,t=document)=>t.querySelector(e),f=(e,t=document)=>[...t.querySelectorAll(e)],c=e=>(e=Number(e)||0,e>=1e6?(e/1e6).toFixed(1)+"M":e>=1e3?(e/1e3).toFixed(1)+"k":String(Math.round(e))),w=()=>n("#settings-content"),k=()=>window.__kryexCurrentSettingsSection?.()==="capabilities";let d=!1,p=null,u=!1;async function b(){try{if(typeof window.kryex<"u"){const{body:t}=await window.__rpc("POST","/code/usage/dashboard",{});p=t?.cost_savings||null}else p={batch_replace_calls:3,batch_replace_files:11,batch_replace_round_trips_saved:8,edit_file_calls_save_cost_on:4,edit_file_calls_save_cost_off:21}}catch{p=null}}function x(){if(u&&!p)return`<div class="use-tiles" style="margin-bottom:0">${'<div class="use-tile"><div class="skel" style="width:60%;height:11px;border-radius:5px"></div><div class="skel" style="width:40%;height:20px;border-radius:5px;margin-top:8px"></div></div>'.repeat(4)}</div>`;const e=p;if(!e)return`<div class="use-empty-inline">Couldn't load cost-savings data.</div>`;if(!((e.batch_replace_calls||0)+(e.edit_file_calls_save_cost_on||0)+(e.edit_file_calls_save_cost_off||0)>0))return'<div class="use-empty-inline">No edit_file or batch_replace calls recorded yet. Turn Save Cost on above, then try a multi-file rename — usage shows up here.</div>';const a=e.batch_replace_files_requested??e.batch_replace_files,s=a>e.batch_replace_files?`${c(e.batch_replace_files)}/${c(a)} files covered`:`${c(e.batch_replace_files)} files covered`;return`<div class="use-tiles" style="margin-bottom:0">
      <div class="use-tile"><div class="use-tile-k">batch_replace calls</div><div class="use-tile-v num">${c(e.batch_replace_calls)}</div><div class="use-tile-sub">${s}</div></div>
      <div class="use-tile"><div class="use-tile-k">Round trips avoided</div><div class="use-tile-v num">${c(e.batch_replace_round_trips_saved)}</div><div class="use-tile-sub">vs one edit_file call per file</div></div>
      <div class="use-tile"><div class="use-tile-k">edit_file · Save Cost ON</div><div class="use-tile-v num">${c(e.edit_file_calls_save_cost_on)}</div><div class="use-tile-sub">single-file edits, still needed</div></div>
      <div class="use-tile"><div class="use-tile-k">edit_file · Save Cost OFF</div><div class="use-tile-v num">${c(e.edit_file_calls_save_cost_off)}</div><div class="use-tile-sub">the old way, for comparison</div></div>
    </div>`}function _(){const e=n("#cap-save-cost-switch");if(!e)return;const t=()=>e.setAttribute("aria-checked",window.__kryexSaveCost?.()?"true":"false"),a=s=>{s.stopPropagation(),window.__kryexSetSaveCost?.(!window.__kryexSaveCost?.()),t()};e.addEventListener("click",a),e.addEventListener("keydown",s=>{(s.key===" "||s.key==="Enter")&&(s.preventDefault(),a(s))}),t()}function S(){const e=n("#cap-doc-extract-switch"),t=n("#cap-doc-extract-warn");if(!e)return;const a=()=>{const i=window.__kryexDocExtractMode?.()==="markitdown";e.setAttribute("aria-checked",i?"true":"false"),t&&(t.style.display=i?"none":"flex")},s=i=>{i.stopPropagation();const o=window.__kryexDocExtractMode?.()==="markitdown"?"direct":"markitdown";window.__kryexSetDocExtractMode?.(o),a()};e.addEventListener("click",s),e.addEventListener("keydown",i=>{(i.key===" "||i.key==="Enter")&&(i.preventDefault(),s(i))}),a()}function E(){const e=n("#cap-plan-confirm-switch");if(!e)return;const t=()=>e.setAttribute("aria-checked",window.__kryexSkipPlanConfirmInBypass?.()?"true":"false"),a=s=>{s.stopPropagation(),window.__kryexSetSkipPlanConfirmInBypass?.(!window.__kryexSkipPlanConfirmInBypass?.()),t()};e.addEventListener("click",a),e.addEventListener("keydown",s=>{(s.key===" "||s.key==="Enter")&&(s.preventDefault(),a(s))}),t()}function L(){const e=n("#cap-full-autonomy-switch");if(!e)return;const t=()=>e.setAttribute("aria-checked",window.__kryexFullAutonomyBypass?.()?"true":"false");let a=!1;const s=async i=>{if(i.stopPropagation(),a)return;const o=!window.__kryexFullAutonomyBypass?.();if(o){a=!0;let l=!1;try{l=!!await window.__kryexConfirmFullAutonomy?.()}catch{l=!1}if(a=!1,!l){t();return}}window.__kryexSetFullAutonomyBypass?.(o),t()};e.addEventListener("click",s),e.addEventListener("keydown",i=>{(i.key===" "||i.key==="Enter")&&(i.preventDefault(),s(i))}),t()}function C(){const e=n("#cap-design-switch");if(!e)return;const t=n("#cap-design-example"),a=()=>{const i=!!window.__kryexDesignEnabled?.();e.setAttribute("aria-checked",i?"true":"false"),t?.classList.toggle("disabled",!i)},s=i=>{i.stopPropagation(),window.__kryexSetDesignEnabled?.(!window.__kryexDesignEnabled?.()),a()};e.addEventListener("click",s),e.addEventListener("keydown",i=>{(i.key===" "||i.key==="Enter")&&(i.preventDefault(),s(i))}),a()}function A(){const e=n("#cap-show-thinking-switch");if(!e)return;const t=()=>e.setAttribute("aria-checked",window.__kryexShowThinking?.()!==!1?"true":"false"),a=async s=>{s.stopPropagation(),await window.__kryexSetShowThinking?.(window.__kryexShowThinking?.()===!1),t()};e.addEventListener("click",a),e.addEventListener("keydown",s=>{(s.key===" "||s.key==="Enter")&&(s.preventDefault(),a(s))}),y=t,t()}let y=null;window.addEventListener("kryex:show-thinking",()=>y?.());const v="kryex.creditCommits";window.__kryexCreditKryex=()=>{try{return localStorage.getItem(v)!=="false"}catch{return!0}};function O(){const e=n("#cap-model-suggest-switch");if(!e)return;const t=()=>window.__kryexModelSuggest?.isOn?.()!==!1,a=()=>e.setAttribute("aria-checked",t()?"true":"false"),s=i=>{i.stopPropagation(),window.__kryexModelSuggest?.setOn?.(!t()),a()};e.addEventListener("click",s),e.addEventListener("keydown",i=>{(i.key===" "||i.key==="Enter")&&(i.preventDefault(),s(i))}),a()}function T(){const e=n("#cap-switch-cost-switch");if(!e)return;const t=()=>window.__kryexModelSwitchCost?.LS_OFF||"kryex.modelSwitchCost.off",a=()=>{try{return localStorage.getItem(t())!=="1"}catch{return!0}},s=()=>e.setAttribute("aria-checked",a()?"true":"false"),i=o=>{o.stopPropagation();try{a()?localStorage.setItem(t(),"1"):localStorage.removeItem(t())}catch{}s()};e.addEventListener("click",i),e.addEventListener("keydown",o=>{(o.key===" "||o.key==="Enter")&&(o.preventDefault(),i(o))}),s()}const g="kryex.creditNotice.v1";window.__kryexCreditNotice=e=>{try{if(!window.__kryexCreditKryex()||localStorage.getItem(g)||!/\bgit\s+commit\b|\bgh\s+pr\s+create\b|\bglab\s+mr\s+create\b/i.test(String(e||"")))return;localStorage.setItem(g,"1")}catch{return}window.__kryexToast?.("Kryex adds “Co-Authored-By: Kryex Code” to commits and “Generated with Kryex Code” to pull requests it makes. Click here to stop adding it (Settings › Capabilities).",{level:"info",duration:16e3,icon:"i-git-branch",onClick:()=>{try{localStorage.setItem(v,"false")}catch{}document.querySelector("#cap-credit-switch")?.setAttribute("aria-checked","false"),window.__kryexToast?.("Done: Kryex won’t credit itself in commits or pull requests. Turn it back on in Settings › Capabilities.",{level:"info",duration:5e3})}})};function D(){const e=n("#cap-credit-switch");if(!e)return;const t=()=>e.setAttribute("aria-checked",window.__kryexCreditKryex()?"true":"false"),a=s=>{s.stopPropagation();try{localStorage.setItem(v,window.__kryexCreditKryex()?"false":"true")}catch{}t()};e.addEventListener("click",a),e.addEventListener("keydown",s=>{(s.key===" "||s.key==="Enter")&&(s.preventDefault(),a(s))}),t()}const m="kryex.osNotifications";window.__kryexOsNotificationsEnabled=()=>{try{return localStorage.getItem(m)!=="false"}catch{return!0}};function P(){const e=n("#cap-os-notif-switch");if(!e)return;const t=()=>e.setAttribute("aria-checked",window.__kryexOsNotificationsEnabled()?"true":"false"),a=i=>{i.stopPropagation();try{localStorage.setItem(m,window.__kryexOsNotificationsEnabled()?"false":"true")}catch{}t()};e.addEventListener("click",a),e.addEventListener("keydown",i=>{(i.key===" "||i.key==="Enter")&&(i.preventDefault(),a(i))}),t();const s=n("#cap-os-notif-settings");s&&((typeof window.kryex>"u"||/Linux/i.test(navigator.platform||""))&&(s.style.display="none"),s.addEventListener("click",i=>{i.stopPropagation(),window.kryex?.postToHost?.(JSON.stringify({command:"openMacSettingsPane",pane:"notifications"}))}))}function I(){const e=n("#cap-ui-tips-switch");if(!e)return;const t=()=>e.setAttribute("aria-checked",window.__kryexUiTipsEnabled?.()?"true":"false"),a=s=>{s.stopPropagation(),window.__kryexSetUiTipsEnabled?.(!window.__kryexUiTipsEnabled?.()),t()};e.addEventListener("click",a),e.addEventListener("keydown",s=>{(s.key===" "||s.key==="Enter")&&(s.preventDefault(),a(s))}),t()}function M(){return`
      <div class="design-example" id="cap-design-example">
        <div class="design-example-label">Example — what render_design produces</div>
        <svg class="design-example-svg" viewBox="0 0 300 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <marker id="dex-arrowhead" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
              <path class="dex-arrow-head" d="M0,0 L8,4 L0,8 Z"/>
            </marker>
          </defs>
          <rect class="dex-box" x="6" y="30" width="82" height="40" rx="8"/>
          <text class="dex-text" x="47" y="54" text-anchor="middle">Frontend</text>
          <line class="dex-arrow" x1="88" y1="50" x2="118" y2="50" marker-end="url(#dex-arrowhead)"/>
          <rect class="dex-box dex-box-accent" x="121" y="30" width="58" height="40" rx="8"/>
          <text class="dex-text dex-text-accent" x="150" y="54" text-anchor="middle">API</text>
          <line class="dex-arrow" x1="179" y1="50" x2="209" y2="50" marker-end="url(#dex-arrowhead)"/>
          <rect class="dex-box" x="212" y="30" width="82" height="40" rx="8"/>
          <text class="dex-text" x="253" y="54" text-anchor="middle">Database</text>
        </svg>
        <div class="design-example-overlay">
          <svg class="ico ico-sm"><use href="#i-lock"/></svg>
          <span>Preview — turn this on to generate diagrams like this, live, in chat</span>
        </div>
      </div>`}const $=[{id:"auto",label:"Auto",desc:"Kryex decides, using the active model’s real context window."},{id:"on_demand",label:"On-demand",desc:"Load rarely-used tools when needed. More messages, lower token cost."},{id:"always",label:"Always available",desc:"Every tool ready from the start. Fewer messages, best accuracy."}];function B(){const e=window.__kryexToolLoadingMode?.()||"always";return`
      <div class="cn2-mode-row tl-mode-row" id="cap-tool-loading-row">
        ${$.map(t=>`
          <button type="button" class="cn2-mode-opt ${e===t.id?"on":""}" data-tl-mode="${t.id}">
            <span class="cn2-mode-label">${t.label}</span>
            <span class="cn2-mode-desc">${t.desc}</span>
          </button>`).join("")}
      </div>`}function H(){const e=n("#cap-tool-loading-row");e&&f("[data-tl-mode]",e).forEach(t=>{t.addEventListener("click",()=>{window.__kryexSetToolLoadingMode?.(t.dataset.tlMode),f("[data-tl-mode]",e).forEach(a=>a.classList.toggle("on",a===t))})})}function q(){return`
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>Always available (default)</b> — every tool's full schema is sent every turn, exactly like before this setting existed. Zero change unless you pick something else.</div>
        <div class="cap-info-state"><b>On-demand</b> — infrequently-used tools (asking clarifying questions, delegating to a sub-agent, checking background jobs, browsing the web, web research, rendering a design when that capability is on, and skills) are hidden until the agent explicitly needs them — either by searching for them, or automatically the moment it actually tries to use one. Saves real tokens on turns that never touch these, at the cost of one extra round-trip the first time one actually is needed.</div>
        <div class="cap-info-state"><b>Auto</b> — Kryex picks Always or On-demand for you, using the active model's real context window (a small/uncalibrated model gets On-demand, where the savings matter; a large-context model gets Always, where a discovery round-trip isn't worth it).</div>
        <div class="cap-info-footnote">Only a subset of tools is ever hidden — everyday tools like read_file, edit_file, and run_command are always available under every mode.</div>
      </div>`}function N(){return`
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>Off (default)</b> — when the agent proposes a plan for a non-trivial task, you review and approve it before anything runs — in every mode, including Bypass. Bypass skips per-action approval cards, but plan sign-off is a separate checkpoint.</div>
        <div class="cap-info-state"><b>On</b> — Bypass mode's own plan proposals auto-approve immediately, no pause at all. Scoped to Bypass only — Manual, Accept-edits, Plan, and Auto always confirm a plan regardless of this setting.</div>
        <div class="cap-info-footnote">Plan mode itself always requires a plan for anything non-trivial; other modes only propose one when the agent judges the task complex or risky enough to want your sign-off.</div>
      </div>`}function F(){return`
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>Off (default, recommended)</b> — even in Bypass mode, reading/writing/running something OUTSIDE this session's working directory still stops for your approval, every time — even if you typed that exact path yourself. The card shows which folder is the sandbox and which target it wants, so you can decide in one click. Delete, format and force-reset style commands also still ask in Bypass mode.</div>
        <ul class="cap-info-list">
          <li>Closes a real incident: without this gate, an agent asked a vague question with no project open scanned the entire drive on its own — Documents, Desktop, other unrelated folders — with zero warning.</li>
        </ul>
        <div class="cap-info-state cap-info-state-off"><b>On</b> — Bypass mode never asks to leave the sandbox, and never asks before a destructive command, full stop. The agent can read, write, or run anything it decides it needs to, anywhere reachable on this machine, with no prompt at any point — the same unattended reach every OTHER Bypass action already has, extended to the two categories that were deliberately held back.</div>
        <div class="cap-info-footnote">Scoped to Bypass only — Manual, Accept-edits, Plan, and Auto are completely unaffected by this toggle either way.</div>
      </div>`}function K(){return`
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>On (default)</b> — a PDF/DOCX/XLSX/PPTX is converted to plain text locally before any model sees it.</div>
        <ul class="cap-info-list">
          <li>Cheaper — roughly the token cost of the document's real content, not the raw file.</li>
          <li>Works with every model, including ones with no document support at all.</li>
        </ul>
        <div class="cap-info-state cap-info-state-off"><b>Off</b> — a PDF is sent to the model as-is, using that provider's own native reading.</div>
        <ul class="cap-info-list">
          <li>Anthropic, Gemini, and Mistral get a real, working attempt.</li>
          <li>Your configured OpenAI-compatible / Azure / Ollama / LM Studio endpoint also gets a real attempt — support depends on that specific endpoint.</li>
          <li>DOCX/XLSX/PPTX have no direct-upload path on any provider — those always need extraction on.</li>
        </ul>
        <div class="cap-info-footnote">If extraction can't find readable text (e.g. a scanned page with no text layer), you'll be asked before anything is sent directly instead.</div>
      </div>`}function X(){return`
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>On</b> — nudges the agent toward a cheaper, deterministic tool path when one is genuinely equivalent to what it would otherwise do.</div>
        <ul class="cap-info-list">
          <li>Example: batch_replace for an identical change across several files, instead of one edit_file call per file.</li>
          <li>Never changes what the agent is allowed to do, or how anything is gated — a pure efficiency preference layered on top.</li>
        </ul>
        <div class="cap-info-state cap-info-state-off"><b>Off (default)</b> — the agent always uses its normal, per-file tool paths, with no cost nudge either way.</div>
        <div class="cap-info-footnote">View audit above shows real, measured call counts — never a fabricated token or dollar estimate.</div>
      </div>`}function G(){return`
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>On (default)</b> — the agent can generate an inline SVG mockup or diagram (UI panel, layout, architecture) right in the chat when you ask it to show or design something visual.</div>
        <ul class="cap-info-list">
          <li>Renders live — zoomable, copyable as SVG code or image, downloadable.</li>
          <li>See the example above for what this actually looks like.</li>
        </ul>
        <div class="cap-info-state cap-info-state-off"><b>Off</b> — that tool is removed entirely; the agent can never reach for it, for any request.</div>
        <ul class="cap-info-list">
          <li>You still get a plain-text description of what it would have shown, plus a one-line reminder of where to turn this back on.</li>
        </ul>
        <div class="cap-info-footnote">Either way, a request for a table, list, or other plain-text format always gets a normal markdown table/list, never a diagram — that's a separate fix, not something this toggle controls.</div>
      </div>`}function r(e){return`<button type="button" class="btn btn-icon btn-sm" data-info="${e}" title="More info" aria-label="More info">
      <svg class="ico ico-xs"><use href="#i-help"/></svg>
    </button>`}function j(){let e=n("#cap-info-pop");return e||(e=document.createElement("div"),e.className="popover cap-info-pop",e.id="cap-info-pop",e.innerHTML='<div class="cap-info-pop-text"></div>',document.body.appendChild(e),e)}function R(e){const t=j();f("[data-info]",e).forEach(a=>{a.addEventListener("click",s=>{s.stopPropagation();const i=a.dataset.info,o=t.classList.contains("open")&&t.dataset.for===i;if(f(".popover").forEach(z=>z.classList.remove("open")),o)return;const l=t.querySelector(".cap-info-pop-text");i==="doc-extract"?l.innerHTML=K():i==="save-cost"?l.innerHTML=X():i==="design"?l.innerHTML=G():i==="tool-loading"?l.innerHTML=q():i==="plan-confirm"?l.innerHTML=N():i==="full-autonomy"?l.innerHTML=F():l.textContent="",t.dataset.for=i,t.classList.add("open"),requestAnimationFrame(()=>window.__kryexAnchorPopover?.(a,t,{align:"right",preferBelow:!0}))})})}function U(){const e=w();e&&(e.innerHTML=`
      <h2>Capabilities</h2>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Save Cost</span>${r("save-cost")}</div>
          <div class="set-desc">Nudges the agent toward cheaper, equivalent tool paths — no change to what it's allowed to do.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center;gap:10px">
          <button class="btn btn-outline btn-sm" id="cap-save-cost-audit-btn">View audit <svg class="ico ico-xs"><use href="#i-chevron-right"/></svg></button>
          <span class="switch" role="switch" aria-checked="false" tabindex="0" id="cap-save-cost-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Document text extraction</span>${r("doc-extract")}</div>
          <div class="set-desc">Converts attached PDF/DOCX/XLSX/PPTX to text locally before any model sees it — cheaper, and works with every model.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-doc-extract-switch"></span>
        </div>
      </div>
      <div class="cap-warn-note" id="cap-doc-extract-warn" style="display:none">
        <svg class="ico ico-sm"><use href="#i-alert"/></svg>
        <span>Not every model supports reading a document directly — Anthropic, Gemini, and Mistral do; support elsewhere depends on your specific endpoint. An attachment that isn't supported shows a clear error in chat rather than failing silently, but turning extraction back on works with everything.</span>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Design &amp; Diagrams</span>${r("design")}</div>
          <div class="set-desc">Lets the agent generate inline SVG mockups and diagrams when you ask to show or design something visual.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-design-switch"></span>
        </div>
      </div>
      ${M()}
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Show thinking</span></div>
          <div class="set-desc">See the model think as it works: a faded block in the chat, right where it happened — before a tool call, between steps, before the answer. It folds away when the model moves on; click to read it again. Shown for models that share their thinking (Claude, Gemini, DeepSeek, Qwen and other reasoning models — marked in the model picker); some, like OpenAI's GPT-5, keep it private. Never sent back to the model, and it doesn't change what it costs.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-show-thinking-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Suggest a model for new conversations</span></div>
          <div class="set-desc">While you write a conversation's first message, Kryex looks at the task on this computer and, when another of your models clearly fits better, offers it above the composer: one that can see your images, a stronger one for a big multi-step job, or a lighter, cheaper one for a quick question on your own key. Only before the first message: switching later makes the model read the whole conversation again at full price.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-model-suggest-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Ask before a model switch that costs more</span></div>
          <div class="set-desc">Each model keeps its own copy of the conversation for about 5 minutes after its last message, and re-reads it at a tenth of the price. Switching to another model in that time makes the new one read the whole conversation again at full price, so Kryex asks first and says how big it is. After those 5 minutes, or on a local model, switching costs nothing extra and nothing is asked.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-switch-cost-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Credit Kryex in commits and pull requests</span></div>
          <div class="set-desc">Commits the agent makes end with “Co-Authored-By: Kryex Code”, and pull requests it opens end with “Generated with Kryex Code”. Turn off to leave both out.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-credit-switch"></span>
        </div>
      </div>
      <div class="set-row set-row-stack">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Tool Loading</span>${r("tool-loading")}</div>
          <div class="set-desc">Controls how many tool definitions the agent is sent every turn — matters most for smaller models with tight context windows.</div>
        </div>
        ${B()}
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Never confirm plans in Bypass mode</span>${r("plan-confirm")}</div>
          <div class="set-desc">Bypass mode still asks you to review a proposed plan by default. Turn this on for true zero-interruption in Bypass specifically — every other mode always confirms a plan regardless of this.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="false" tabindex="0" id="cap-plan-confirm-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Full autonomy in Bypass mode</span>${r("full-autonomy")}</div>
          <div class="set-desc">Bypass mode still asks before leaving this session's working directory, and before delete, format and force-reset style commands. Turn this on to remove both checks too — the agent can then reach anywhere on this machine and run those commands with no prompt at all.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="false" tabindex="0" id="cap-full-autonomy-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Interface tooltips</span></div>
          <div class="set-desc">Small hover explanations on icon-only controls — Attach, the context and permission-mode chips, the titlebar's icons, and the dock menu's items. Off removes all of them at once, everywhere.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-ui-tips-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Desktop notifications</span></div>
          <div class="set-desc">A system notification when a task finishes, fails or needs your permission, a background job ends, or an admin decides on a request — only while Kryex isn't the focused window. If none appear, your system may be blocking them for Kryex.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center;gap:10px">
          <button class="btn btn-outline btn-sm" id="cap-os-notif-settings" type="button">Notification settings</button>
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-os-notif-switch"></span>
        </div>
      </div>`,_(),S(),C(),D(),O(),T(),A(),H(),E(),L(),I(),P(),R(e),n("#cap-save-cost-audit-btn",e)?.addEventListener("click",V))}function Y(){const e=w();e&&(e.innerHTML=`
      <button class="sa-back-btn" id="cap-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Capabilities
      </button>
      <h2>Save Cost — audit</h2>
      <p class="use-caption">Real, audited counts of every edit_file and batch_replace call on this machine — no fabricated token or dollar estimate.</p>
      <div class="use-card">${x()}</div>`,n("#cap-back",e)?.addEventListener("click",()=>{d=!1,h()}))}function h(){k()&&(d?Y():U())}async function V(){d=!0,u=!0,h(),await b(),u=!1,d&&h()}window.addEventListener("kryex:settings-section-shown",e=>{if(e.detail?.section!=="capabilities"){d=!1;return}h()})})();
