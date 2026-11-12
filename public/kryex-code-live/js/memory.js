(()=>{const a=(e,t=document)=>t.querySelector(e),u=(e,t=document)=>[...t.querySelectorAll(e)],i=e=>String(e).replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t]),p=()=>typeof window.kryex<"u";async function M(e,t){const s=await window.__rpc("POST",e,t);if(s&&s.status>=400){const n=s.body||{};throw new Error(n.error||n.detail||n.message||`Couldn't save (error ${s.status}).`)}return s}function I(e){const t=e&&e.message||"Couldn't save — please try again.";window.__kryexToast&&window.__kryexToast(t,{level:"warn"})}const R=()=>window.__kryexWorkspacePath||"";async function ve(e){if(e({loading:!1,error:""}),window.kryex?.attach?.pickFiles){let t;try{t=await window.kryex.attach.pickFiles()}catch{return e({loading:!1,error:"File picker failed — try again."}),null}const s=t?.[0];if(!s?.path)return null;e({loading:!0,error:""});try{const n=await window.__rpc("POST","/code/skills/extract_file",{path:s.path});if(n?.status>=400){const r=n.body?.error||`Couldn't read ${s.name} — try again or paste the text in manually.`;return e({loading:!1,error:r}),null}return e({loading:!1,error:""}),n?.body?.content||""}catch(n){return e({loading:!1,error:n?.message||`Couldn't read ${s.name} — try again or paste the text in manually.`}),null}}return new Promise(t=>{const s=document.createElement("input");s.type="file",s.accept=".md,.txt",s.addEventListener("change",async()=>{const n=s.files?.[0];t(n?await n.text():null)},{once:!0}),s.click()})}const L=()=>a("#settings-content"),Ne=["skills","sk-detail"],Re=()=>{const e=window.__kryexCurrentSettingsSection?.();return Ne.includes(l)?e==="skills":e==="memory"},ae=e=>{const t=Math.max(0,Date.now()/1e3-(Number(e)||0));return t<60?"just now":t<3600?`${Math.floor(t/60)}m ago`:t<86400?`${Math.floor(t/3600)}h ago`:`${Math.floor(t/86400)}d ago`};let l="list",w=null,me=null,Ae=null,b=null,D=!1,h=null;const fe={"behavioral-rules":{title:"Remember corrections for this repo",what:"When you deny something Kryex tries to do and explain WHY, that exact correction is saved for this repo and quietly reminded to the agent on every future turn against it — in every session, not just this one conversation.",example:'You deny an edit and type "always use single quotes in this file." The next time — even in a brand-new chat, next week — Kryex already knows not to use double quotes here, without you saying it again.',onIf:"You want Kryex to build up real, lasting knowledge of how you like this specific repo worked on, so you stop repeating the same correction every session.",offIf:"You’re on a shared or public machine, running throwaway/test conversations you don’t want influencing future sessions, or you specifically want a clean slate every time.",footnote:"Scoped per-repo, never shown as a visible chat message — a short, capped list quietly added to the agent’s own instructions for that repo only. Manage the saved list any time from the button next to this toggle."},"failed-attempts":{title:"Remember failed attempts across sessions",what:"If Kryex hits the exact same failure 6 times in a row on a real task — not a one-off guess — that specific failed approach is remembered for this repo, so a brand-new session later doesn’t blindly repeat something already proven not to work.",example:'Kryex tries editing a config file the same broken way 6 times and gives up. Weeks later, in a totally different chat, if it starts down a similar path, it’s reminded up front: "this exact approach already failed here — try something else."',onIf:"You want Kryex to genuinely learn from its own past mistakes on this repo, instead of a fresh session re-discovering the same dead end from scratch.",offIf:"Your repo changes fast enough that an old failure might no longer apply (e.g. you just fixed the underlying cause), and you’d rather every session try with a completely open mind.",footnote:'Recorded automatically by Kryex from its own repeated failures — not something you said — so this is a different kind of memory than "Remember corrections" above. Both can be on, off, or set independently.'},"stuck-loop-recovery":{title:"Auto-recover from stuck loops",what:"If Kryex is stuck on the exact same failure 6 times in a row — even after already being nudged once to change strategy — it automatically compresses the stuck part of the conversation into a short summary and restarts from your original goal, instead of a 7th identical attempt.",example:'You ask it to fix a bug; it tries the same broken edit 6 times. Instead of trying a 7th time the same way, it compresses that stretch away (keeping a short "here’s what was tried and why it failed" note), and takes a genuinely different approach — or asks you for help.',onIf:"You want Kryex to self-correct when it’s genuinely stuck, without you having to notice and step in manually every time.",offIf:"You want to see the FULL, uncompressed history of every attempt yourself (e.g. debugging the agent’s own behavior), and you’re fine manually stepping in when it gets stuck.",footnote:"Only ever fires after a genuine, repeated failure — never during normal, working turns. A lighter first warning (after 3 recurring failures, no compression) always stays on regardless of this setting."}};function Be(e){const t=fe[e];return t?`
      <div class="mem-info-section">
        <div class="mem-info-section-title">What it does</div>
        <div class="mem-info-section-text">${i(t.what)}</div>
      </div>
      <div class="mem-info-example">
        <div class="mem-info-example-label">Example</div>
        <div class="mem-info-example-text">${i(t.example)}</div>
      </div>
      <div class="mem-info-when">
        <div class="mem-info-when-row mem-info-when-on"><b>Turn ON if</b> — ${i(t.onIf)}</div>
        <div class="mem-info-when-row mem-info-when-off"><b>Turn OFF if</b> — ${i(t.offIf)}</div>
      </div>
      <div class="mem-info-footnote">${i(t.footnote)}</div>`:""}function Ue(e){const t=fe[e],s=a("#mem-info-modal-scrim");!t||!s||(a("#mem-info-modal-title").textContent=t.title,a("#mem-info-modal-body").innerHTML=Be(e),s.classList.add("open"))}function ze(){const e=a("#mem-info-modal-scrim");if(!e||e.dataset.bound)return;e.dataset.bound="1";const t=()=>e.classList.remove("open");a("#mem-info-modal-close")?.addEventListener("click",t),e.addEventListener("click",s=>{s.target===e&&t()}),document.addEventListener("keydown",s=>{s.key==="Escape"&&e.classList.contains("open")&&t()})}function qe(){const e=a("#mem-behavioral-rules-switch");if(!e)return;const t=()=>e.setAttribute("aria-checked",window.__kryexBehavioralRulesEnabled?.()?"true":"false"),s=n=>{n.stopPropagation(),window.__kryexSetBehavioralRulesEnabled?.(!window.__kryexBehavioralRulesEnabled?.()),t()};e.addEventListener("click",s),e.addEventListener("keydown",n=>{(n.key===" "||n.key==="Enter")&&(n.preventDefault(),s(n))}),t()}function Ge(){const e=a("#mem-failed-attempts-switch");if(!e)return;const t=()=>e.setAttribute("aria-checked",window.__kryexFailedAttemptsEnabled?.()?"true":"false"),s=n=>{n.stopPropagation(),window.__kryexSetFailedAttemptsEnabled?.(!window.__kryexFailedAttemptsEnabled?.()),t()};e.addEventListener("click",s),e.addEventListener("keydown",n=>{(n.key===" "||n.key==="Enter")&&(n.preventDefault(),s(n))}),t()}function We(){const e=a("#mem-stuck-loop-recovery-switch");if(!e)return;const t=()=>e.setAttribute("aria-checked",window.__kryexStuckLoopRecoveryEnabled?.()?"true":"false"),s=n=>{n.stopPropagation(),window.__kryexSetStuckLoopRecoveryEnabled?.(!window.__kryexStuckLoopRecoveryEnabled?.()),t()};e.addEventListener("click",s),e.addEventListener("keydown",n=>{(n.key===" "||n.key==="Enter")&&(n.preventDefault(),s(n))}),t()}let k=null;async function Xe(){try{if(p()){const{body:e}=await window.__rpc("POST","/code/sandbox/retention/get",{});k=e?.days??30}else k=30}catch{k=k??30}}async function Ve(e){const t=k;if(k=e,ge(),!!p()){try{const{body:s}=await window.__rpc("POST","/code/sandbox/retention/set",{days:e});k=s?.days??e}catch{k=t}ge()}}function ge(){const e=a("#mem-sandbox-retention-select");e&&k!==null&&(e.value=String(k))}function Te(){const e=a("#mem-sandbox-retention-select");e&&(ge(),e.addEventListener("change",()=>Ve(parseInt(e.value,10))))}async function be(){try{if(p()){const{body:e}=await window.__rpc("POST","/code/behavioral_rules/list_repos",{});w=e?.repos||[]}else w=[{repo_key:"demo",repo_root:"C:\\demo\\repo",count:2,last_activity:Date.now()/1e3}]}catch{w=w||[]}}async function Qe(e){try{if(p()){const{body:t}=await window.__rpc("POST","/code/behavioral_rules/list_rules",{repo_key:e});b=t?.rules||[]}else b=[{id:"demo1",text:"Never rename the CSS variable --accent, other components depend on the exact name",tool_name:"edit_file",count:2,last_reinforced:Date.now()/1e3}]}catch{b=b||[]}}function Je(){const e=L();if(!e)return;const t=(w||[]).map(s=>`
      <div class="plan-pane-row" data-repo-key="${i(s.repo_key)}" style="cursor:pointer">
        <div class="plan-pane-row-title">${i(s.repo_root)}</div>
        <div class="plan-pane-row-meta">${s.count} correction${s.count===1?"":"s"} · last ${ae(s.last_activity)}</div>
      </div>`).join("");e.innerHTML=`
      <button class="sa-back-btn" id="mem-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Memory
      </button>
      <h2>Remembered corrections</h2>
      <p class="use-caption">Every repo Kryex has stored a real correction for. Click one to see and manage what's remembered.</p>
      <div class="use-card">${D&&!w?'<div class="use-empty-inline">Loading…</div>':!w||!w.length?'<div class="use-empty-inline">Nothing remembered yet — this fills in the first time you deny an action and explain why.</div>':`<div class="plan-pane-list">${t}</div>`}</div>`,a("#mem-back",e)?.addEventListener("click",()=>{l="list",o()}),u(".plan-pane-row",e).forEach(s=>{s.addEventListener("click",()=>at(s.dataset.repoKey,(w.find(n=>n.repo_key===s.dataset.repoKey)||{}).repo_root||s.dataset.repoKey))})}function Ze(e){const t=h===e.id;return`
      <div class="set-row" data-rule-id="${i(e.id)}">
        <div class="set-info">
          <div class="set-desc" style="color:var(--text-1)">${i(e.text)}</div>
          <div class="plan-pane-row-meta">${i(e.tool_name||"")}${e.count>1?` · corrected ${e.count}x`:""} · last ${ae(e.last_reinforced)}</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center;gap:6px;flex:none">
          ${t?`
            <span style="font:400 var(--fs-caption)/1 var(--font-ui);color:var(--text-3)">Delete this?</span>
            <button class="btn btn-outline btn-sm" data-br-cancel-del>Cancel</button>
            <button class="btn btn-sm" style="background:var(--danger);color:#fff" data-br-confirm-del="${i(e.id)}">Delete</button>
          `:`
            <button class="btn btn-icon btn-sm" data-br-ask-del="${i(e.id)}" title="Delete this correction" aria-label="Delete this correction">
              <svg class="ico ico-xs"><use href="#i-x"/></svg>
            </button>
          `}
        </div>
      </div>`}function et(){const e=L();if(!e)return;const t=(b||[]).map(Ze).join(""),s=h==="__all__";e.innerHTML=`
      <button class="sa-back-btn" id="mem-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Remembered corrections
      </button>
      <h2>${i(Ae||"")}</h2>
      <p class="use-caption">These are re-shown to the agent on every future turn against this repo, exactly as listed here.</p>
      <div class="use-card">${D&&!b?'<div class="use-empty-inline">Loading…</div>':!b||!b.length?'<div class="use-empty-inline">Nothing left here.</div>':t}</div>
      ${b&&b.length?`
        <div style="margin-top:var(--s-3)">
          ${s?`
            <span style="font:400 var(--fs-ui)/1 var(--font-ui);color:var(--text-3);margin-right:8px">Delete ALL corrections for this repo?</span>
            <button class="btn btn-outline btn-sm" id="mem-br-clear-cancel">Cancel</button>
            <button class="btn btn-sm" style="background:var(--danger);color:#fff" id="mem-br-clear-confirm">Delete all</button>
          `:'<button class="btn btn-outline btn-sm" id="mem-br-clear-ask">Clear all for this repo</button>'}
        </div>`:""}`,a("#mem-back",e)?.addEventListener("click",()=>{l="br-repos",h=null,o()}),u("[data-br-ask-del]",e).forEach(n=>n.addEventListener("click",()=>{h=n.dataset.brAskDel,o()})),u("[data-br-cancel-del]",e).forEach(n=>n.addEventListener("click",()=>{h=null,o()})),u("[data-br-confirm-del]",e).forEach(n=>n.addEventListener("click",()=>tt(n.dataset.brConfirmDel))),a("#mem-br-clear-ask",e)?.addEventListener("click",()=>{h="__all__",o()}),a("#mem-br-clear-cancel",e)?.addEventListener("click",()=>{h=null,o()}),a("#mem-br-clear-confirm",e)?.addEventListener("click",st)}async function tt(e){h=null;try{p()&&await window.__rpc("POST","/code/behavioral_rules/delete",{repo_key:me,rule_id:e})}catch{}b=(b||[]).filter(t=>t.id!==e),o(),be()}async function st(){h=null;try{p()&&await window.__rpc("POST","/code/behavioral_rules/clear_repo",{repo_key:me})}catch{}b=[],o(),be()}async function nt(){l="br-repos",D=!0,o(),await be(),D=!1,l==="br-repos"&&o()}async function at(e,t){l="br-rules",me=e,Ae=t,b=null,h=null,D=!0,o(),await Qe(e),D=!1,l==="br-rules"&&o()}let K=null,ye=!1;async function Pe(){try{if(p()){const{body:e}=await window.__rpc("POST","/code/project_instructions/list_repos",{});K=e?.repos||[]}else K=[{repo_root:"C:\\demo\\other-repo",repo_name:"other-repo",filename:".kryex/KRYEX.md",last_activity:Date.now()/1e3}]}catch{K=K||[]}}function it(){const e=L();if(!e)return;const t=R(),s=(K||[]).filter(r=>r.repo_root!==t),n=s.map(r=>`
      <div class="plan-pane-row" data-repo-root="${i(r.repo_root)}" style="cursor:pointer">
        <div class="plan-pane-row-title">${i(r.repo_name)}</div>
        <div class="plan-pane-row-meta"><span class="mono">${i(r.filename)}</span> · ${i(r.repo_root)} · last ${ae(r.last_activity)}</div>
      </div>`).join("");e.innerHTML=`
      <button class="sa-back-btn" id="mem-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Memory
      </button>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--s-3)">
        <div class="set-title-row"><h2 style="margin:0">Project instructions</h2>${se("project-instructions")}</div>
        <button class="btn btn-primary btn-sm" id="mem-pi-create-btn"><svg class="ico ico-xs"><use href="#i-pencil"/></svg> Create</button>
      </div>
      <p class="use-caption">A KRYEX.md the agent reads every turn for that specific repo. Click one below to view or edit it.</p>
      ${t?`
        <div class="plan-pane-row" data-repo-root="${i(t)}" style="cursor:pointer;margin-bottom:var(--s-3)">
          <div class="plan-pane-row-title">${i(t.split(/[\\/]/).filter(Boolean).pop()||t)} <span style="color:var(--text-4);font-weight:400">— currently open</span></div>
          <div class="plan-pane-row-meta">${i(t)}</div>
        </div>
      `:""}
      <div class="use-card">${ye&&!K?'<div class="use-empty-inline">Loading…</div>':s.length?`<div class="plan-pane-list">${n}</div>`:`<div class="use-empty-inline">${t?"No other repo has one yet.":"Nothing set up yet — open a repo to create its first project instructions file."}</div>`}</div>`,a("#mem-back",e)?.addEventListener("click",()=>{l="list",o()}),u(".plan-pane-row",e).forEach(r=>{r.addEventListener("click",()=>xe(r.dataset.repoRoot))}),a("#mem-pi-create-btn",e)?.addEventListener("click",async()=>{if(!window.kryex?.workspace?.pick)return;const r=await window.kryex.workspace.pick().catch(()=>null);r&&xe(r)}),pe(e)}async function Ie(){l="pi-catalog",ye=!0,o(),await Pe(),ye=!1,l==="pi-catalog"&&o()}let ke=!1,y=null,x="",ie=!1,G=!1,O=!1,oe="",De=null,A="eye";function he(){return De||R()}async function ot(){const e=he();if(!e){y={exists:!1,filename:".kryex/KRYEX.md",content:"",noRepo:!0};return}try{if(p()){const{body:t}=await window.__rpc("POST","/code/project_instructions/get",{repo_root:e});y=t||{exists:!1,filename:".kryex/KRYEX.md",content:""}}else y={exists:!0,filename:".kryex/KRYEX.md",content:"# Example\nAlways run `npm test` before considering a change done."}}catch{y={exists:!1,filename:".kryex/KRYEX.md",content:""}}x=y.content||""}function we(){const e=L();if(!e)return;const t=he();e.innerHTML=`
      <button class="sa-back-btn" id="mem-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Project instructions
      </button>
      <div class="set-title-row"><h2 style="margin:0">${t?i(t.split(/[\\/]/).filter(Boolean).pop()||t):"Project instructions"}</h2>${t?se("project-instructions"):""}</div>
      <p class="use-caption">${t?`Read by the agent at the start of every turn against <span class="mono">${i(t)}</span>.`:"No repo is currently open — open one to view or edit its project instructions."}</p>
      ${t?`
        ${ke&&!y?'<div class="use-empty-inline">Loading…</div>':`
          <div class="sk-content-toolbar" style="margin-top:0">
            <button type="button" class="sk-mode-btn ${A==="code"?"active":""}" data-pi-mode="code" title="Edit"><svg class="ico ico-sm"><use href="#i-code"/></svg></button>
            <button type="button" class="sk-mode-btn ${A==="eye"?"active":""}" data-pi-mode="eye" title="Preview"><svg class="ico ico-sm"><use href="#i-eye"/></svg></button>
            <span style="flex:1"></span>
            <button type="button" class="btn btn-outline btn-sm" id="mem-pi-upload" ${O?"disabled":""}>
              ${O?'<span class="sk-addfile-spinner"></span> Extracting…':'<svg class="ico ico-xs"><use href="#i-upload"/></svg> Upload'}
            </button>
          </div>
          ${oe?`
          <div class="sk-upload-warn" style="margin-top:0;margin-bottom:var(--s-2)">
            <svg class="ico ico-sm"><use href="#i-alert"/></svg>
            <span>${i(oe)}</span>
          </div>`:""}
          <div class="use-card" style="padding:0;position:relative">
            ${A==="code"?`
              <textarea id="mem-pi-editor" class="mem-pi-editor" placeholder="e.g. Always run tests before considering a change done. Never touch files under legacy/." ${O?"disabled":""}>${i(x)}</textarea>
              ${O?'<div class="sk-addfile-overlay"><span class="sk-addfile-spinner sk-addfile-spinner-lg"></span><span>Extracting text from your file…</span></div>':""}
            `:`
              <div class="plan-md" style="padding:var(--s-3);min-height:260px">${x.trim()?window.__kryexRenderMarkdown?.(x)??i(x):'<span style="color:var(--text-4)">Nothing written yet.</span>'}</div>
            `}
          </div>
          <div style="margin-top:var(--s-3);display:flex;align-items:center;gap:10px">
            ${A==="code"?`
              <button class="btn btn-primary btn-sm" id="mem-pi-save" ${ie?"disabled":""}>${ie?"Saving…":"Save"}</button>
              <span style="font:400 var(--fs-caption)/1 var(--font-ui);color:var(--text-4)">${y?.exists?`Editing ${i(y.filename)}`:`Will create ${i(y?.filename||".kryex/KRYEX.md")}`}${G?" · Saved":""}</span>
            `:`
              <button class="btn btn-outline btn-sm" id="mem-pi-edit-btn"><svg class="ico ico-xs"><use href="#i-pencil"/></svg> Edit</button>
            `}
          </div>`}
      `:""}`,a("#mem-back",e)?.addEventListener("click",()=>{l="pi-catalog",o()}),u("[data-pi-mode]",e).forEach(s=>s.addEventListener("click",()=>{A=s.dataset.piMode,o()})),a("#mem-pi-edit-btn",e)?.addEventListener("click",()=>{A="code",o()}),pe(e),a("#mem-pi-editor",e)?.addEventListener("input",s=>{x=s.target.value,G=!1}),a("#mem-pi-save",e)?.addEventListener("click",rt),a("#mem-pi-upload",e)?.addEventListener("click",async()=>{const s=await ve(({loading:n,error:r})=>{O=n,oe=r,we()});s!=null&&(x=s,G=!1,we())})}async function rt(){const e=he();if(e){ie=!0,o();try{p()&&await M("/code/project_instructions/save",{repo_root:e,content:x,filename:y?.filename||".kryex/KRYEX.md"}),y={...y,exists:!0,content:x},G=!0,Pe()}catch(t){I(t)}ie=!1,o()}}async function xe(e){l="instructions",De=e||null,ke=!0,y=null,G=!1,O=!1,oe="",A="eye",o(),await ot(),ke=!1,l==="instructions"&&o()}let _e=!1,_=null,E="",re=!1,W=!1,H=!1,le="",T="eye";async function lt(){try{if(p()){const{body:e}=await window.__rpc("POST","/code/global_instructions/get",{});_=e||{exists:!1,content:""}}else _={exists:!0,content:"Always write commit messages in the imperative mood."}}catch{_={exists:!1,content:""}}E=_.content||""}function Ee(){const e=L();e&&(e.innerHTML=`
      <button class="sa-back-btn" id="mem-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Memory
      </button>
      <h2>Global instructions</h2>
      <p class="use-caption">Read by the agent at the start of every turn, for every repo — your own standing conventions, not tied to any one project. Applies alongside that repo's own Project instructions, never in place of them.</p>
      ${_e&&!_?'<div class="use-empty-inline">Loading…</div>':`
        <div class="sk-content-toolbar" style="margin-top:0">
          <button type="button" class="sk-mode-btn ${T==="code"?"active":""}" data-gi-mode="code" title="Edit"><svg class="ico ico-sm"><use href="#i-code"/></svg></button>
          <button type="button" class="sk-mode-btn ${T==="eye"?"active":""}" data-gi-mode="eye" title="Preview"><svg class="ico ico-sm"><use href="#i-eye"/></svg></button>
          <span style="flex:1"></span>
          <button type="button" class="btn btn-outline btn-sm" id="mem-gi-upload" ${H?"disabled":""}>
            ${H?'<span class="sk-addfile-spinner"></span> Extracting…':'<svg class="ico ico-xs"><use href="#i-upload"/></svg> Upload'}
          </button>
        </div>
        ${le?`
        <div class="sk-upload-warn" style="margin-top:0;margin-bottom:var(--s-2)">
          <svg class="ico ico-sm"><use href="#i-alert"/></svg>
          <span>${i(le)}</span>
        </div>`:""}
        <div class="use-card" style="padding:0;position:relative">
          ${T==="code"?`
            <textarea id="mem-gi-editor" class="mem-pi-editor" placeholder="e.g. Always write commit messages in the imperative mood. Prefer small, focused PRs." ${H?"disabled":""}>${i(E)}</textarea>
            ${H?'<div class="sk-addfile-overlay"><span class="sk-addfile-spinner sk-addfile-spinner-lg"></span><span>Extracting text from your file…</span></div>':""}
          `:`
            <div class="plan-md" style="padding:var(--s-3);min-height:260px">${E.trim()?window.__kryexRenderMarkdown?.(E)??i(E):'<span style="color:var(--text-4)">Nothing written yet.</span>'}</div>
          `}
        </div>
        <div style="margin-top:var(--s-3);display:flex;align-items:center;gap:10px">
          ${T==="code"?`
            <button class="btn btn-primary btn-sm" id="mem-gi-save" ${re?"disabled":""}>${re?"Saving…":"Save"}</button>
            <span style="font:400 var(--fs-caption)/1 var(--font-ui);color:var(--text-4)">${_?.exists?"Saved":"Nothing saved yet"}${W?" · Saved":""}</span>
          `:`
            <button class="btn btn-outline btn-sm" id="mem-gi-edit-btn"><svg class="ico ico-xs"><use href="#i-pencil"/></svg> Edit</button>
          `}
        </div>`}`,a("#mem-back",e)?.addEventListener("click",()=>{l="list",o()}),u("[data-gi-mode]",e).forEach(t=>t.addEventListener("click",()=>{T=t.dataset.giMode,o()})),a("#mem-gi-edit-btn",e)?.addEventListener("click",()=>{T="code",o()}),a("#mem-gi-editor",e)?.addEventListener("input",t=>{E=t.target.value,W=!1}),a("#mem-gi-save",e)?.addEventListener("click",ct),a("#mem-gi-upload",e)?.addEventListener("click",async()=>{const t=await ve(({loading:s,error:n})=>{H=s,le=n,Ee()});t!=null&&(E=t,W=!1,Ee())}))}async function ct(){re=!0,o();try{p()&&await M("/code/global_instructions/save",{content:E}),_={..._,exists:!0,content:E},W=!0}catch(e){I(e)}re=!1,o()}async function Ke(){l="global-instructions",_e=!0,_=null,W=!1,H=!1,le="",T="eye",o(),await lt(),_e=!1,l==="global-instructions"&&o()}let j=!1,f=null,X="",$e=null,V="overview",S="eye",P="",Y=!1,ce=!1,F=null,dt=null,v={name:"",trigger:"",content:"",enabled:!0},de=!1,Q="",N=!1,B="";async function Le(){try{if(p()){const{body:e}=await window.__rpc("POST","/code/skills/list",{repo_root:R()});f=e?.skills||[]}else f=[{id:"demo-g",name:"commit-style",trigger:"writing a commit message",content:"Imperative mood, 50 char summary, reference the ticket number when there is one.",scope:"global",shadowed:!1,enabled:!0,updated_at:Date.now()/1e3},{id:"demo-r",name:"add-api-endpoint",trigger:"adding a new REST endpoint to this service",content:`1. Add the route in routes.py
2. Add a schema in schemas.py
3. Add a test in tests/`,scope:"repo",shadowed:!1,enabled:!0,updated_at:Date.now()/1e3-3600}]}catch{f=f||[]}}function ut(e,t){return t?`${e.name} ${e.trigger||""}`.toLowerCase().includes(t.toLowerCase()):!0}function J(e){return(f||[]).find(t=>t.id===e)||null}async function Oe(e){const t=!e.enabled;e.enabled=t,o();try{p()&&await M("/code/skills/toggle",{scope:e.scope,repo_root:R(),id:e.id,enabled:t})}catch(s){e.enabled=!t,o(),I(s)}}function Se(e,t){return`<span class="switch" role="switch" aria-checked="${e?"true":"false"}" tabindex="0" ${t}></span>`}function pt(e){return e.scope==="org"?"Organization":e.scope==="kryex"?"Built into Kryex":e.scope==="global"?"Global":"This repo"}function vt(e){const t=e.scope==="org"||e.scope==="kryex";return`
      <div class="sk-row sk-row-clickable" data-skill-id="${i(e.id)}">
        <div class="sk-row-name">${i(e.name)}${e.shadowed_by_org?` <span class="sk-row-note" title="Your organization has a skill with this name; the agent uses that one.">replaced by your organization's</span>`:e.scope==="kryex"&&e.shadowed?` <span class="sk-row-note" title="A skill of yours or your organization's has this name; the agent uses that one.">replaced by yours</span>`:""}</div>
        <div class="sk-row-meta">${ae(e.updated_at)}</div>
        <div class="sk-row-scope">${pt(e)}</div>
        <div class="sk-row-ctl">${t?`<span class="sk-row-lock" title="${e.scope==="kryex"?"Built into Kryex Code — always available, read-only":"Set by your organization's admin — always on, read-only here"}"><svg class="ico ico-sm"><use href="#i-lock"/></svg></span>`:Se(e.enabled!==!1,`data-sk-row-toggle="${i(e.id)}"`)}</div>
      </div>`}function mt(){return`
      <button type="button" class="pop-item" data-sk-add="upload"><svg class="ico ico-sm"><use href="#i-upload"/></svg> Upload skill</button>
      <button type="button" class="pop-item" data-sk-add="create"><svg class="ico ico-sm"><use href="#i-pencil"/></svg> Create a skill</button>
      <button type="button" class="pop-item" data-sk-add="ask-kryex"><svg class="ico ico-sm"><use href="#i-chat"/></svg> Ask Kryex to create</button>`}function ft(){a("#settings-scrim")?.classList.remove("open");const e=window.__kryexConvStore?.active?.();e&&window.__kryexAttachments&&(window.__kryexAttachments.list(e).some(s=>s.kind==="skill-create")||window.__kryexAttachments.add(e,[{kind:"skill-create",name:"create-skill",text:""}]));const t=a("#composer-input");t&&t.focus()}function He(){let e=a("#sk-add-pop");return e||(e=document.createElement("div"),e.className="popover",e.id="sk-add-pop",document.body.appendChild(e),e)}function gt(){const e=L();if(!e)return;const t=a("#sk-search",e),s=!!t&&document.activeElement===t,n=s?t.selectionStart:0,r=(f||[]).filter(c=>ut(c,X)),d=r.map(vt).join("");if(e.innerHTML=`
      <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--s-3)">
        <h2 style="margin:0">Skills</h2>
        <button class="btn btn-primary btn-sm" id="sk-add-btn">Add <svg class="ico ico-xs"><use href="#i-chevron-down"/></svg></button>
      </div>
      <p class="use-caption">Global skills work in every repo; repo-specific ones only apply here and override a global skill of the same name. The toggle controls whether the agent can find and use it at all.${(f||[]).some(c=>c.scope==="org")?" <strong>Organization</strong> skills are set by your admin for everyone — always on, and read-only here.":""}</p>
      <div class="sk-toolbar">
        <div class="sk-search-wrap">
          <svg class="ico ico-sm"><use href="#i-search"/></svg>
          <input type="text" class="sk-search-input" id="sk-search" placeholder="Search skills…" value="${i(X)}">
        </div>
      </div>
      <div class="sk-table">
        <div class="sk-thead"><div>Skill</div><div>Last updated</div><div>Scope</div><div></div></div>
        ${j&&!f?'<div class="use-empty-inline">Loading…</div>':r.length?d:`<div class="use-empty-inline">${X?"No skills match your search.":`No skills saved yet — create one, upload one, or ask the agent to "remember this as a skill" while it's working.`}</div>`}
      </div>`,a("#sk-search",e)?.addEventListener("input",c=>{X=c.target.value,o()}),s){const c=a("#sk-search",e);if(c){c.focus();try{c.setSelectionRange(n,n)}catch{}}}u(".sk-row-clickable",e).forEach(c=>{c.addEventListener("click",m=>{m.target.closest("[data-sk-row-toggle]")||Fe(c.dataset.skillId)})}),u("[data-sk-row-toggle]",e).forEach(c=>{c.addEventListener("click",m=>{m.stopPropagation(),Oe(J(c.dataset.skRowToggle))})}),a("#sk-add-btn",e)?.addEventListener("click",c=>{c.stopPropagation();const m=c.currentTarget,$=He(),Me=$.classList.contains("open");u(".popover").forEach(C=>C.classList.remove("open")),!Me&&($.innerHTML=mt(),$.classList.add("open"),requestAnimationFrame(()=>window.__kryexAnchorPopover?.(m,$,{align:"right",preferBelow:!0})),u("[data-sk-add]",$).forEach(C=>C.addEventListener("click",()=>{$.classList.remove("open"),C.dataset.skAdd==="create"?yt():C.dataset.skAdd==="ask-kryex"?ft():_t()})))})}let U=!1;function bt(){let e=a("#sk-create-modal");return e||(e=document.createElement("div"),e.className="sk-upload-scrim",e.id="sk-create-modal",document.body.appendChild(e),e.addEventListener("click",t=>{t.target===e&&z()}),e)}function yt(){v={name:"",trigger:"",content:"",enabled:!0},de=!1,Q="",U=!0,Z()}function z(){U=!1,Z()}async function kt(){const e=await ve(({loading:t,error:s})=>{de=t,Q=s,Z()});e!=null&&(v.content=e,Z())}function Z(){const e=a("#sk-create-modal");if(!U){e?.classList.remove("open");return}const t=bt();t.classList.add("open");const s=v,n=s.name.trim()&&s.content.trim(),r=de;t.innerHTML=`
      <div class="sk-upload-card sk-create-card" role="dialog" aria-modal="true" aria-labelledby="sk-create-title">
        <div class="sk-upload-head">
          <h2 id="sk-create-title">Create a skill</h2>
          <button type="button" class="btn btn-icon btn-sm" id="sk-create-close" aria-label="Close"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
        </div>
        <label class="sk-field-label" for="sk-create-name">Skill name</label>
        <input type="text" class="sk-editor-name" id="sk-create-name" placeholder="e.g. weekly-status-report" value="${i(s.name)}">
        <label class="sk-field-label" for="sk-create-trigger">Description</label>
        <textarea class="sk-editor-trigger" id="sk-create-trigger" placeholder="When does this apply? e.g. Use when asked for a status update or progress summary.">${i(s.trigger)}</textarea>
        <div class="sk-content-toolbar">
          <label class="sk-field-label" style="margin:0" for="sk-create-content">Instructions</label>
          <span style="flex:1"></span>
          <button type="button" class="btn btn-outline btn-sm" id="sk-create-addfile" ${r?"disabled":""}>
            ${r?'<span class="sk-addfile-spinner"></span> Extracting…':'<svg class="ico ico-xs"><use href="#i-plus"/></svg> Add file'}
          </button>
          <button type="button" class="btn btn-icon btn-sm" id="sk-create-copy" title="Copy" aria-label="Copy"><svg class="ico ico-sm"><use href="#i-copy"/></svg></button>
        </div>
        ${Q?`
        <div class="sk-upload-warn" style="margin-top:0;margin-bottom:var(--s-2)">
          <svg class="ico ico-sm"><use href="#i-alert"/></svg>
          <span>${i(Q)}</span>
        </div>`:""}
        <div class="use-card" style="padding:0;position:relative">
          <textarea class="mem-pi-editor" id="sk-create-content" style="min-height:220px" placeholder="The actual procedure or knowledge, written as instructions to follow — or click Add file to load one from a document." ${r?"disabled":""}>${i(s.content)}</textarea>
          ${r?'<div class="sk-addfile-overlay"><span class="sk-addfile-spinner sk-addfile-spinner-lg"></span><span>Extracting text from your file…</span></div>':""}
        </div>
        <div class="sk-create-enable-row">
          <div>
            <div class="sk-create-enable-label">Enable this skill</div>
            <div class="sk-create-enable-sub">Off saves it, but the agent won't find or use it until you turn it on.</div>
          </div>
          ${Se(s.enabled!==!1,'id="sk-create-enable-toggle"')}
        </div>
        <div class="sk-create-actions">
          <button class="btn btn-outline btn-sm" id="sk-create-cancel">Cancel</button>
          <button class="btn btn-primary btn-sm" id="sk-create-submit" ${n&&!r?"":"disabled"}>Create</button>
        </div>
      </div>`,a("#sk-create-close",t)?.addEventListener("click",z),a("#sk-create-cancel",t)?.addEventListener("click",z),a("#sk-create-name",t)?.addEventListener("input",d=>{v.name=d.target.value,je()}),a("#sk-create-trigger",t)?.addEventListener("input",d=>{v.trigger=d.target.value}),a("#sk-create-content",t)?.addEventListener("input",d=>{v.content=d.target.value,je()}),a("#sk-create-submit",t)?.addEventListener("click",ht),a("#sk-create-enable-toggle",t)?.addEventListener("click",d=>{v.enabled=v.enabled===!1,d.currentTarget.setAttribute("aria-checked",v.enabled?"true":"false")}),a("#sk-create-addfile",t)?.addEventListener("click",kt),a("#sk-create-copy",t)?.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(v.content||"")}catch{}})}document.addEventListener("keydown",e=>{e.key==="Escape"&&U&&z()});function je(){const e=a("#sk-create-submit");e&&(e.disabled=!(v.name.trim()&&v.content.trim()))}async function ht(){try{p()&&await M("/code/skills/save",{scope:"global",name:v.name.trim(),trigger:v.trigger.trim(),content:v.content,enabled:v.enabled!==!1})}catch(e){I(e);return}z(),j=!0,o(),await Le(),j=!1,o()}let ee=!1;function wt(e){const t=String(e||""),s=/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(t);if(!s)return{ok:!1,error:"SKILL.md must start with YAML frontmatter (---)"};const[,n,r]=s,d=Me=>{const C=new RegExp(`^${Me}:\\s*(.*)$`,"m").exec(n);return C?C[1].trim().replace(/^["']|["']$/g,""):""},c=d("name");if(!c)return{ok:!1,error:"The frontmatter is missing a 'name' field."};const m=d("description"),$=r.trim();return $?{ok:!0,name:c.slice(0,80),trigger:m.slice(0,200),content:$}:{ok:!1,error:"There’s no content below the frontmatter — a skill needs actual instructions in the body."}}function xt(){let e=a("#sk-upload-modal");return e||(e=document.createElement("div"),e.className="sk-upload-scrim",e.id="sk-upload-modal",document.body.appendChild(e),e.addEventListener("click",t=>{t.target===e&&te()}),e)}function _t(){B="",N=!1,ee=!0,q()}function te(){ee=!1,q()}function q(){const e=a("#sk-upload-modal");if(!ee){e?.classList.remove("open");return}const t=xt();t.classList.add("open"),t.innerHTML=`
      <div class="sk-upload-card" role="dialog" aria-modal="true" aria-labelledby="sk-upload-title">
        <div class="sk-upload-head">
          <h2 id="sk-upload-title">Upload skill</h2>
          <button type="button" class="btn btn-icon btn-sm" id="sk-upload-close" aria-label="Close"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
        </div>
        <p class="sk-upload-desc">A SKILL.md-shaped file — name (and optionally a description of when to use it) in a YAML frontmatter block, then the actual instructions below it. After upload you'll get a chance to review and edit everything before it's saved.</p>
        ${B?`
        <div class="sk-upload-warn">
          <svg class="ico ico-sm"><use href="#i-alert"/></svg>
          <span>${i(B)}</span>
        </div>`:""}
        <div class="sk-upload-drop ${N?"dragover":""}" id="sk-upload-drop">
          <svg class="ico" style="width:28px;height:28px"><use href="#i-paperclip"/></svg>
          <span>Drag and drop or click to upload</span>
          <input type="file" id="sk-upload-input" accept=".md" style="display:none">
        </div>
        <div class="sk-upload-reqs">File requirements
          <ul>
            <li>A .md file that starts with YAML frontmatter (---) including a name field</li>
          </ul>
        </div>
      </div>`,a("#sk-upload-close",t)?.addEventListener("click",te);const s=a("#sk-upload-drop",t),n=a("#sk-upload-input",t);s?.addEventListener("click",()=>n?.click()),n?.addEventListener("change",()=>{n.files?.[0]&&Ye(n.files[0])}),s?.addEventListener("dragover",r=>{r.preventDefault(),N||(N=!0,q())}),s?.addEventListener("dragleave",()=>{N=!1,q()}),s?.addEventListener("drop",r=>{r.preventDefault(),N=!1;const d=r.dataTransfer?.files?.[0];d&&Ye(d)})}document.addEventListener("keydown",e=>{e.key==="Escape"&&ee&&te()});async function Ye(e){if(B="",!/\.md$/i.test(e.name)){B="Only .md files are supported.",q();return}const t=await e.text(),s=wt(t);if(!s.ok){B=s.error,q();return}te(),v={name:s.name,trigger:s.trigger,content:s.content,enabled:!0},de=!1,Q="",U=!0,Z()}function Fe(e){l="sk-detail",$e=e,V="overview",S="eye",F=null,dt=null,P=J(e)?.content||"",Y=!1,o()}function Et(e){return`
      <button type="button" class="pop-item" data-sk-menu-action="try"><svg class="ico ico-sm"><use href="#i-chat"/></svg> Try in chat</button>
      ${e.read_only?"":'<button type="button" class="pop-item" data-sk-menu-action="suggest"><svg class="ico ico-sm"><use href="#i-send"/></svg> Suggest to your organization</button>'}
      ${e.read_only?"":'<button type="button" class="pop-item pop-item-danger" data-sk-menu-action="delete"><svg class="ico ico-sm"><use href="#i-trash"/></svg> Remove</button>'}`}function $t(e){return e.scope==="org"?`Organization skill · set by your admin for everyone · read-only here${e.version?` · v${i(String(e.version))}`:""}`:e.scope==="kryex"?"Built into Kryex Code · uses the libraries Kryex ships, nothing to install · read-only":e.scope==="global"?"Global skill · usable in every repo":`Repo skill · ${i(e.repo_root||"this repo")} only`}function Lt(){const e=L();if(!e)return;const t=J($e);if(!t){l="skills",o();return}const s=F===t.id;t.read_only&&(S="eye"),e.innerHTML=`
      <button class="sa-back-btn" id="mem-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Skills
      </button>
      <div class="sk-detail-head">
        <div>
          <div class="sk-detail-title">${i(t.name)}
            <button type="button" class="btn btn-icon btn-sm" data-info="sk-precedence" title="More info" aria-label="More info"><svg class="ico ico-xs"><use href="#i-help"/></svg></button>
          </div>
          <div class="sk-detail-sub">${$t(t)}</div>
        </div>
        <div class="sk-detail-ctl">
          ${t.read_only?`<span class="sk-row-lock" title="Set by your organization's admin"><svg class="ico ico-sm"><use href="#i-lock"/></svg></span>`:Se(t.enabled!==!1,'id="sk-detail-toggle"')}
          <button type="button" class="btn btn-icon btn-sm" id="sk-detail-menu-btn" title="More" aria-label="More"><svg class="ico ico-sm"><use href="#i-more-vert"/></svg></button>
        </div>
      </div>
      ${t.shadowed_by_org?`
        <div class="cap-warn-note">Your organization has a skill with this name, so the agent uses the organization's version. Rename this one to use both.</div>`:""}
      ${s?`
        <div class="cap-warn-note" style="display:flex;align-items:center;gap:10px">
          <span>Delete "${i(t.name)}"? This can't be undone.</span>
          <span style="flex:1"></span>
          <button class="btn btn-outline btn-sm" id="sk-detail-del-cancel">Cancel</button>
          <button class="btn btn-sm" style="background:var(--danger);color:#fff" id="sk-detail-del-confirm">Delete</button>
        </div>`:""}
      <div class="sk-tabs">
        <button type="button" class="sk-tab ${V==="overview"?"active":""}" data-sk-tab="overview">Overview</button>
        <button type="button" class="sk-tab ${V==="contents"?"active":""}" data-sk-tab="contents">Contents</button>
      </div>
      ${V==="overview"?`
        <div class="sk-overview-grid">
          <div class="sk-overview-desc">${i(t.trigger)||'<span style="color:var(--text-4)">No trigger description saved.</span>'}</div>
          <div class="sk-trigger-card">
            <div class="sk-trigger-card-label">Use in chat</div>
            <div class="sk-trigger-card-value">/${i(t.name)}</div>
          </div>
        </div>`:`
        <div class="sk-contents-toolbar">
          ${t.read_only?"":`<button type="button" class="sk-mode-btn ${S==="code"?"active":""}" data-sk-mode="code" title="Edit"><svg class="ico ico-sm"><use href="#i-code"/></svg></button>`}
          <button type="button" class="sk-mode-btn ${S==="eye"?"active":""}" data-sk-mode="eye" title="Preview"><svg class="ico ico-sm"><use href="#i-eye"/></svg></button>
        </div>
        <div class="use-card" style="padding:0">
          ${S==="code"?`<textarea class="mem-pi-editor" id="sk-contents-editor" style="min-height:260px">${i(P)}</textarea>`:`<div class="plan-md" style="padding:var(--s-3);min-height:260px">${window.__kryexRenderMarkdown?.(P)??i(P)}</div>`}
        </div>
        <div style="margin-top:var(--s-3);display:flex;align-items:center;gap:10px">
          ${S==="code"?`
            <button class="btn btn-primary btn-sm" id="sk-contents-save" ${Y&&!ce?"":"disabled"}>${ce?"Saving…":"Save"}</button>
            ${Y?'<span style="font:400 var(--fs-caption)/1 var(--font-ui);color:var(--text-4)">Unsaved changes</span>':""}
          `:t.read_only?`
            <span style="font:400 var(--fs-caption)/1.4 var(--font-ui);color:var(--text-4)">Managed by your organization's admin in the Kryex console.</span>
          `:`
            <button class="btn btn-outline btn-sm" id="sk-contents-edit-btn"><svg class="ico ico-xs"><use href="#i-pencil"/></svg> Edit</button>
          `}
        </div>
      `}`,a("#mem-back",e)?.addEventListener("click",()=>{l="skills",o()}),a("#sk-detail-toggle",e)?.addEventListener("click",()=>Oe(t)),u("[data-sk-tab]",e).forEach(n=>n.addEventListener("click",()=>{V=n.dataset.skTab,o()})),u("[data-sk-mode]",e).forEach(n=>n.addEventListener("click",()=>{S=n.dataset.skMode,o()})),a("#sk-contents-edit-btn",e)?.addEventListener("click",()=>{S="code",o()}),a("#sk-contents-editor",e)?.addEventListener("input",n=>{P=n.target.value,Y=!0,St()}),a("#sk-contents-save",e)?.addEventListener("click",Ct),a("#sk-detail-del-cancel",e)?.addEventListener("click",()=>{F=null,o()}),a("#sk-detail-del-confirm",e)?.addEventListener("click",()=>Pt(t.id,t.scope)),pe(e),a("#sk-detail-menu-btn",e)?.addEventListener("click",n=>{n.stopPropagation();const r=n.currentTarget,d=He(),c=d.classList.contains("open");u(".popover").forEach(m=>m.classList.remove("open")),!c&&(d.innerHTML=Et(t),d.classList.add("open"),requestAnimationFrame(()=>window.__kryexAnchorPopover?.(r,d,{align:"right",preferBelow:!0})),u("[data-sk-menu-action]",d).forEach(m=>m.addEventListener("click",()=>{d.classList.remove("open"),m.dataset.skMenuAction==="try"?Tt(t):m.dataset.skMenuAction==="suggest"?Rt(t):(F=t.id,o())})))})}function St(){const e=a("#sk-contents-save");e&&(e.disabled=!Y)}async function Ct(){const e=J($e);if(e){ce=!0,o();try{p()&&await M("/code/skills/save",{scope:e.scope,repo_root:e.repo_root||R(),name:e.name,trigger:e.trigger||"",content:P}),e.content=P,Y=!1}catch(t){I(t)}ce=!1,o()}}let g=null;function Mt(){let e=a("#sk-suggest-modal");return e||(e=document.createElement("div"),e.className="sk-upload-scrim",e.id="sk-suggest-modal",document.body.appendChild(e),e.addEventListener("click",t=>{t.target===e&&!g?.busy&&ue()}),e)}function Rt(e){g={skill:e,note:"",busy:!1,error:""},Ce()}function ue(){g=null,a("#sk-suggest-modal")?.classList.remove("open")}function Ce(){if(!g)return;const e=Mt();e.classList.add("open");const{skill:t,note:s,busy:n,error:r}=g;e.innerHTML=`
      <div class="sk-upload-card" role="dialog" aria-modal="true" aria-labelledby="sk-suggest-title" style="width:min(560px, calc(100vw - 64px))">
        <div class="sk-upload-head">
          <h2 id="sk-suggest-title">Suggest to your organization</h2>
          <button type="button" class="btn btn-icon btn-sm" id="sk-suggest-close" aria-label="Close" ${n?"disabled":""}><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
        </div>
        <p class="use-caption" style="margin-top:0">Your organization's admins will review “${i(t.name)}”. If they approve it, it becomes an organization skill everyone they choose can use — they may edit it first. You'll see their decision in Settings › My requests.</p>
        <label class="sk-field-label" for="sk-suggest-note">Why should your organization have it? <span style="color:var(--text-4)">(optional)</span></label>
        <textarea class="sk-editor-trigger" id="sk-suggest-note" maxlength="1000" placeholder="e.g. Saves me an hour every release — the team could use it too." ${n?"disabled":""}>${i(s)}</textarea>
        ${r?`<div class="sk-upload-warn" style="margin-top:var(--s-2)"><svg class="ico ico-sm"><use href="#i-alert"/></svg><span>${i(r)}</span></div>`:""}
        <div style="display:flex;justify-content:flex-end;gap:var(--s-2);margin-top:var(--s-3)">
          <button type="button" class="btn btn-outline btn-sm" id="sk-suggest-cancel" ${n?"disabled":""}>Cancel</button>
          <button type="button" class="btn btn-primary btn-sm" id="sk-suggest-send" ${n?"disabled":""}>${n?"Sending…":"Send to admins"}</button>
        </div>
      </div>`,a("#sk-suggest-close",e)?.addEventListener("click",ue),a("#sk-suggest-cancel",e)?.addEventListener("click",ue),a("#sk-suggest-note",e)?.addEventListener("input",d=>{g.note=d.target.value}),a("#sk-suggest-send",e)?.addEventListener("click",At),n||a("#sk-suggest-note",e)?.focus()}async function At(){if(!(!g||g.busy)){g.busy=!0,g.error="",Ce();try{const e=g.skill;if(!p())throw new Error("Open Kryex Code to suggest a skill.");const t=await M("/code/org/suggest_skill",{scope:e.scope,repo_root:R(),id:e.id,note:g.note});ue(),window.__kryexToast?.(t?.body?.message||"Sent to your organization's admins.",{level:"info",duration:5e3})}catch(e){if(!g)return;g.busy=!1,g.error=e&&e.message||"Couldn't send it.",Ce()}}}function Tt(e){a("#settings-scrim")?.classList.remove("open");const t=window.__kryexConvStore?.active?.();t&&window.__kryexAttachments&&(window.__kryexAttachments.list(t).some(n=>n.kind==="skill"&&n.name===e.name)||window.__kryexAttachments.add(t,[{kind:"skill",name:e.name,text:e.trigger||""}]));const s=a("#composer-input");s&&s.focus()}async function Pt(e,t){F=null;const s=l==="sk-detail";try{p()&&await M("/code/skills/delete",{scope:t,repo_root:R(),id:e})}catch(n){I(n),o();return}f=(f||[]).filter(n=>n.id!==e),s&&(l="skills"),o()}async function It(){l="skills",j=!0,f=null,X="",F=null,o(),await Le(),j=!1,l==="skills"&&o()}function Dt(){return`
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>Global</b> — usable in every repo, from the moment it's saved.</div>
        <div class="cap-info-state"><b>This repo</b> — usable only when this exact repo is open. If a repo-specific skill shares a name with a global one, the repo-specific version wins here — the global one is simply not shown while this repo's is available.</div>
        <div class="cap-info-footnote">The toggle above controls whether the agent can find or load this skill at all — a disabled skill stays here so you can turn it back on.</div>
      </div>`}function Kt(){return`
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>Where it lives</b> — .kryex/KRYEX.md at that repo's root. An older repo that already has a KRYEX.md, AGENTS.md, or .kryexrules directly at its root keeps using that same file — nothing is ever moved or duplicated.</div>
        <div class="cap-info-state"><b>Read every turn</b> — by the agent, for that specific repo only. General conventions and standing rules, not the per-correction memory "Remember corrections" tracks above.</div>
        <div class="cap-info-footnote">Separate from Global instructions below — that one applies to every repo, this one only to its own.</div>
      </div>`}function se(e){return`<button type="button" class="btn btn-icon btn-sm" data-info="${e}" title="More info" aria-label="More info">
      <svg class="ico ico-xs"><use href="#i-help"/></svg>
    </button>`}function Ot(){let e=a("#mem-info-pop");return e||(e=document.createElement("div"),e.className="popover cap-info-pop",e.id="mem-info-pop",e.innerHTML='<div class="cap-info-pop-text"></div>',document.body.appendChild(e),e)}function pe(e){const t=Ot();ze(),u("[data-info]",e).forEach(s=>{s.addEventListener("click",n=>{n.stopPropagation();const r=s.dataset.info;if(fe[r]){Ue(r);return}const d=t.classList.contains("open")&&t.dataset.for===r;if(u(".popover").forEach(m=>m.classList.remove("open")),d)return;const c=t.querySelector(".cap-info-pop-text");r==="sk-precedence"?c.innerHTML=Dt():r==="project-instructions"?c.innerHTML=Kt():c.textContent="",t.dataset.for=r,t.classList.add("open"),requestAnimationFrame(()=>window.__kryexAnchorPopover?.(s,t,{align:"right",preferBelow:!0}))})})}function Ht(){const e=L();e&&(e.innerHTML=`
      <h2>Memory</h2>
      <p class="use-caption">What Kryex remembers about your work, and how it's used.</p>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Remember corrections for this repo</span>${se("behavioral-rules")}</div>
          <div class="set-desc">When you deny an action and explain why, that correction is remembered for this repo and quietly applied on future turns — in every session, so you don't repeat yourself.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center;gap:10px">
          <button class="btn btn-outline btn-sm" id="mem-br-manage-btn">Manage <svg class="ico ico-xs"><use href="#i-chevron-right"/></svg></button>
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="mem-behavioral-rules-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Project instructions</span></div>
          <div class="set-desc">A KRYEX.md the agent reads every turn against that specific repo — general conventions, not per-correction memory.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <button class="btn btn-outline btn-sm" id="mem-pi-manage-btn">Manage <svg class="ico ico-xs"><use href="#i-chevron-right"/></svg></button>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Global instructions</span></div>
          <div class="set-desc">Your own standing conventions, applied to every repo — separate from and additive with each repo's own Project instructions.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <button class="btn btn-outline btn-sm" id="mem-gi-manage-btn">Edit <svg class="ico ico-xs"><use href="#i-chevron-right"/></svg></button>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Remember failed attempts across sessions</span>${se("failed-attempts")}</div>
          <div class="set-desc">When Kryex hits the same failure 6 times in a row on a real task, that's remembered for this repo — so a brand-new session doesn't blindly repeat it.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="mem-failed-attempts-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Auto-recover from stuck loops</span>${se("stuck-loop-recovery")}</div>
          <div class="set-desc">If Kryex gets genuinely stuck on the same failure, it compresses the stuck part of the conversation and starts fresh from the original goal instead of digging in further.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="mem-stuck-loop-recovery-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Auto-clean no-workspace sessions after</span></div>
          <div class="set-desc">How long a conversation with no project folder keeps its private scratch files before Kryex clears it — "Keep this session" (per-session, in the sidebar) always overrides this regardless of what's set here.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <select class="input" id="mem-sandbox-retention-select" style="width:auto;min-width:110px">
            <option value="7">7 days</option>
            <option value="30">30 days</option>
            <option value="90">90 days</option>
            <option value="0">Never</option>
          </select>
        </div>
      </div>`,qe(),Ge(),We(),pe(e),a("#mem-br-manage-btn",e)?.addEventListener("click",nt),a("#mem-pi-manage-btn",e)?.addEventListener("click",Ie),a("#mem-gi-manage-btn",e)?.addEventListener("click",Ke),k===null?Xe().then(()=>{Re()&&Te()}):Te())}function o(){Re()&&(l==="br-repos"?Je():l==="br-rules"?et():l==="global-instructions"?Ee():l==="pi-catalog"?it():l==="instructions"?we():l==="skills"?gt():l==="sk-detail"?Lt():Ht())}window.addEventListener("kryex:settings-section-shown",e=>{const t=e.detail?.section;t==="memory"?(l="list",o()):t==="skills"&&It(),t!=="skills"&&(ee&&te(),U&&z())}),window.__kryexOpenProjectInstructionsFor=e=>{e&&(Ie(),xe(e))},window.__kryexSkillsForSearch=()=>f?f.map(e=>({id:e.id,name:e.name,trigger:e.trigger||"",scope:e.scope||"",enabled:e.enabled!==!1})):null;let ne=null;window.__kryexPrefetchSkills=()=>f||ne?ne||Promise.resolve():(ne=Le().finally(()=>{ne=null}),ne),window.__kryexOpenSkill=async e=>{window.__kryexOpenSettings?.("skills");for(let t=0;t<60&&(j||!f);t++)await new Promise(s=>setTimeout(s,50));l==="skills"&&J(e)&&Fe(e)},window.__kryexOpenGlobalInstructions=()=>{window.__kryexOpenSettings?.("memory"),Ke()}})();
