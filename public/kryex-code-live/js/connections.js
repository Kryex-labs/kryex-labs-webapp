(()=>{const P=typeof window.kryex<"u",y=(e,s=document)=>s.querySelector(e),B=(e,s=document)=>[...s.querySelectorAll(e)],o=e=>String(e??"").replace(/[&<>"']/g,s=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[s]),f={none:0,read:1,write:2,admin:3},J={none:"NO ACCESS",read:"READ",write:"WRITE",admin:"ADMIN"},R={read:"cap-read",write:"cap-write",admin:"cap-admin"},q=e=>String(e||"none").toLowerCase(),A=e=>e?.type==="browser_mcp",Q={none:"NO ACCESS",read:"OBSERVE",write:"INTERACT",admin:"FULL CONTROL"},b=(e,s)=>(A(s)?Q:J)[e]||"NO ACCESS",V={read:{icon:"i-eye",title:"Read",tag:"Least privilege",line:"Query and inspect data — no changes.",caps:["Run read-only (SELECT) queries","Inspect tables, columns & schema","Cannot modify any data"]},write:{icon:"i-pencil",title:"Write",tag:"Elevated",line:"Read, plus insert, update and delete rows.",caps:["Everything in Read","Insert / update / delete rows","No schema or permission changes"]},admin:{icon:"i-shield",title:"Admin",tag:"Full control",line:"Complete control, including schema.",caps:["Everything in Write","Create / alter / drop tables","Manage indexes & migrations"]}},z={read:{icon:"i-eye",title:"Observe",tag:"Least privilege",line:"Navigate and read pages — no interaction.",caps:["Open URLs and read page content","Screenshots, console & network logs","Cannot click, type, or submit anything"]},write:{icon:"i-pencil",title:"Interact",tag:"Elevated",line:"Observe, plus click, type, and manage tabs.",caps:["Everything in Observe","Click, type, open/close/switch tabs","Still bound by the org’s domain policy"]},admin:{icon:"i-shield",title:"Full control",tag:"Full control",line:"Reserved for future high-risk actions.",caps:["Everything in Interact","Reserved — not yet used by any action"]}},X={read:{icon:"i-eye",title:"Read",tag:"Least privilege",line:"Use the tools that only look things up.",caps:["Tools graded “reads” (search, get, list…)","Nothing that changes data","Admin rules on tools still apply"]},write:{icon:"i-pencil",title:"Write",tag:"Elevated",line:"Read, plus tools that create or change things.",caps:["Everything in Read","Tools that create, update or comment","No delete / high-impact tools"]},admin:{icon:"i-shield",title:"Admin",tag:"Full control",line:"Every tool, including deletes and high-impact ones.",caps:["Everything in Write","Delete and other high-impact tools","Still asks first where your admin set it"]}},I=e=>A(e)?z:e?.type==="generic_mcp"?X:V;function Z(e,s=34){const n=e?.type,a=A(e),i=T(e)!=="none",d=a?null:window.BrandLogos?.colorFor(n),m=a?`<svg class="ico" style="width:${Math.round(s*.5)}px;height:${Math.round(s*.5)}px"><use href="#i-globe"/></svg>`:window.BrandLogos?.hasLogo(n)?window.BrandLogos.svg(n,Math.round(s*.56)):`<svg class="ico" style="width:${Math.round(s*.5)}px;height:${Math.round(s*.5)}px"><use href="#i-database"/></svg>`,h=i&&d?`background:${d}1c;border-color:${d}40`:"";return`<span class="conn-mark ${i?"":"muted"}" style="width:${s}px;height:${s}px;${h}">${m}</span>`}const M={version:12,granted:[{connection:"agent-playground-db",type:"postgres",capability:"read",approve_first:!1,description:"Sandbox Supabase project for testing the Kryex agent MCP integration.",tools:[{name:"query"}]},{connection:"analytics-warehouse",type:"postgres",capability:"write",approve_first:!0,description:"Product analytics warehouse. Read/write, but writes are held for admin approval.",tools:[{name:"query"},{name:"list_tables"}]},{connection:"ops-metastore",type:"mysql",capability:"admin",approve_first:!1,description:"Operational metadata store — full administrative access.",tools:[{name:"query"}]},{connection:"github mcp",type:"generic_mcp",capability:"read",approve_first:!1,description:"GitHub's official MCP server.",tools:[{name:"get_file_contents",op_class:"read",capability:"read"},{name:"search_code",op_class:"read",capability:"read"},{name:"list_pull_requests",op_class:"read",capability:"read"},{name:"create_pull_request",op_class:"write",capability:"none"},{name:"create_or_update_file",op_class:"write",capability:"read",requires_approval:!0},{name:"delete_file",op_class:"admin",capability:"none"}]},{connection:"deepwiki mcp",type:"generic_mcp",capability:"read",approve_first:!1,description:"Ask questions about any public GitHub repository.",tools:[{name:"ask_question",op_class:"read",capability:"read"},{name:"read_wiki_contents",op_class:"read",capability:"read"},{name:"read_wiki_structure",op_class:"read",capability:"read"}]},{connection:"web-access-test",type:"browser_mcp",capability:"write",approve_first:!1,description:"Org-wide browser access — allowlisted domains only.",tools:[{name:"navigate"},{name:"read_page"},{name:"click"},{name:"type"},{name:"get_console"},{name:"network_requests"},{name:"screenshot"},{name:"new_tab"},{name:"switch_tab"},{name:"list_tabs"},{name:"close_tab"}]}],no_access:[{connection:"orders-db",type:"postgres",description:"Production orders database — customer and fulfillment records.",tools:[{name:"query"}]},{connection:"wizard-test-db",type:"postgres",description:"Wizard end-to-end verification database.",tools:[{name:"query"}],pending_request:{capability:"read",approval_id:4021}}]};async function ee(){if(P){const{body:e}=await window.__rpc("POST","/mcp/manifest",{});return e}return new Promise(e=>setTimeout(()=>e(structuredClone(M)),150))}async function se(e,s,n){if(P){const{body:i}=await window.__rpc("POST","/mcp/request-access",{connection:e,capability:s,reason:n});return i}await new Promise(i=>setTimeout(i,260));const a=[...M.granted,...M.no_access].find(i=>i.connection===e);return a&&(a.pending_request={capability:s,approval_id:Math.floor(Math.random()*9e3+1e3)}),{ok:!0,status:"pending",capability:s,approval_id:a?.pending_request?.approval_id}}let v=null,C=null,c={mode:"list",tab:"yours",q:""},O="idle";function D(){if(O!=="idle")return;O="loading";const e=s=>new Promise(n=>{const a=document.createElement("script");a.src=s,a.onload=n,a.onerror=n,document.head.appendChild(a)});e("js/mcp-brands.js?v=1").then(()=>e("js/conn-logos.js?v=1")).then(()=>{O="ready",x()})}const W=(e,s)=>window.KxConnLogo?window.KxConnLogo.html(e,s):Z(e,s),E=e=>window.KxConnLogo?window.KxConnLogo.typeLabel(e):String(e?.type||"connection"),ne=e=>e==="generic_mcp"?"mcp":e==="browser_mcp"||e==="web_research"?"web":["databricks","datadog","snowflake","bigquery","redshift"].includes(e)?"platform":"db",te=[["db","Databases"],["platform","Data platforms"],["mcp","MCP servers"],["web","Web tools"]],L=new Map,S=()=>window.__kryexCurrentSettingsSection?.()==="connections",_=()=>y("#settings-content"),ae=()=>[...v?.granted||[],...v?.no_access||[]],N=e=>ae().find(s=>s.connection===e),ie=e=>(v?.granted||[]).some(s=>s.connection===e.connection),T=e=>ie(e)?q(e.capability):"none",Y=e=>e?.pending_request?q(e.pending_request.capability):L.has(e?.connection)?L.get(e.connection):null;async function $(e){try{const s=await ee(),n=JSON.stringify(s)!==JSON.stringify(v);v=s;for(const a of[...L.keys()]){const i=N(a);i&&i.pending_request&&L.delete(a)}(n||!e)&&x()}catch(s){e||ue(s?.message||"Could not load connections.")}}function oe(){C||(C=setInterval(()=>{if(!S()){F();return}$(!0)},3e3))}function F(){C&&(clearInterval(C),C=null)}function x(){if(!S())return;const e=_();!e||!v||(c.mode==="detail"&&N(c.connection)?pe(e,N(c.connection)):(c={...c,mode:"list"},le(e)))}const ge=(e,s)=>`<span class="badge conn-cap ${R[e]||""}">${b(e,s)}</span>`,p=(e,s="ico ico-sm")=>`<svg class="${s}"><use href="#${e}"/></svg>`;function ce(e){const s=T(e),n=Y(e);return n&&s==="none"?`<span class="cx-chip cx-chip-wait">${p("i-clock")}Requested</span>`:s==="none"?`<span class="cx-add" aria-hidden="true" title="Request access">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>`:`<span class="cx-chip kx-lvl kx-lvl-${s}">${o(b(s,e))}</span>${n?`<span class="cx-chip cx-chip-wait kx-lvl-up" title="You asked for ${o(b(n,e))}">${p("i-clock")}${o(b(n,e))} asked</span>`:""}`}function re(e){const s=(e.tools||[]).length,n=[E(e),s?`${s} tool${s===1?"":"s"}`:"",e.approve_first?"changes ask first":""].filter(Boolean).join(" · ");return`
      <div class="cx-card conn-row" role="button" tabindex="0" data-conn="${o(e.connection)}" aria-label="${o(e.connection)} details">
        ${W(e,40)}
        <div class="cx-card-main">
          <div class="cx-card-name conn-name">${o(e.connection)}</div>
          <div class="cx-card-tag">${o(e.description||"")}</div>
          <div class="cx-card-by">${o(n)}</div>
        </div>
        <div class="cx-card-act kx-card-act">${ce(e)}</div>
      </div>`}function le(e){D();const s=v.granted||[],n=v.no_access||[],a=(c.q||"").trim().toLowerCase();let i=c.tab==="available"?n:s;a&&(i=i.filter(r=>[r.connection,r.description,r.type,E(r)].some(u=>String(u||"").toLowerCase().includes(a))));const d=te.map(([r,u])=>[u,i.filter(g=>ne(g.type)===r)]).filter(([,r])=>r.length);let m;d.length?m=d.map(([r,u])=>`
        <div class="cx-section-label">${r}<span class="cx-count">${u.length}</span></div>
        <div class="cx-grid">${u.map(re).join("")}</div>`).join(""):a?m=`<div class="conn-empty cx-message">${p("i-search","conn-empty-ico")}
        <div class="conn-empty-title">No matches</div><div class="conn-empty-sub">Nothing matches “${o(c.q)}”.</div></div>`:c.tab==="yours"&&v.degraded&&!n.length?m=`<div class="conn-empty cx-message">${p("i-alert","conn-empty-ico")}
        <div class="conn-empty-title">Couldn't confirm your connections</div>
        <div class="conn-empty-sub">We're having trouble reaching Kryex Cloud right now, so this may not reflect your real access — not necessarily that you have none. Retrying automatically.</div>
        <button class="btn btn-outline btn-sm" id="conn-degraded-retry" style="margin-top:10px">Retry now</button></div>`:c.tab==="yours"?m=`<div class="conn-empty cx-message">${p("i-database","conn-empty-ico")}
        <div class="conn-empty-title">No connections yet</div>
        <div class="conn-empty-sub">When your admin grants you a database, MCP server or web access it appears here, ready for the agent to use within your access level.</div>
        ${n.length?'<button class="btn btn-outline btn-sm" data-tab="available" style="margin-top:10px">See what you can request</button>':""}</div>`:m=`<div class="conn-empty cx-message">${p("i-check","conn-empty-ico")}
        <div class="conn-empty-title">Nothing else to request</div>
        <div class="conn-empty-sub">You already have every connection your organization set up. New ones appear here when your admin adds them.</div></div>`,e.innerHTML=`
      <div class="cx-head"><h2>Connections</h2>
        <div class="cx-head-right">
          <div class="cx-seg" role="tablist" aria-label="Connection list">
            <button role="tab" aria-selected="${c.tab==="yours"}" class="${c.tab==="yours"?"on":""}" data-tab="yours">Yours${s.length?`<span class="cx-seg-n">${s.length}</span>`:""}</button>
            <button role="tab" aria-selected="${c.tab==="available"}" class="${c.tab==="available"?"on":""}" data-tab="available">Available${n.length?`<span class="cx-seg-n kx-seg-n-muted">${n.length}</span>`:""}</button>
          </div>
          <label class="cx-search">${p("i-search")}<input id="conn-q" placeholder="Search" value="${o(c.q||"")}" aria-label="Search connections"></label>
        </div>
      </div>
      <div class="cx-sub">Databases, MCP servers and web access your admin set up. Access is role-based and checked on every call — Kryex Code only uses what you're allowed to.${v.version!=null?` <span class="kx-synced">Synced · v${o(v.version)}</span>`:""}</div>
      ${m}
      <div class="cx-trust kx-conn-trust">${p("i-shield")}<div>Every call is authorized against your live access and recorded in your organization's audit log. A call beyond your access is refused with a reason — never run silently.</div></div>`,e.querySelectorAll("[data-tab]").forEach(r=>r.addEventListener("click",()=>{c={...c,tab:r.dataset.tab},x()}));const h=y("#conn-q",e);h?.addEventListener("input",()=>{c={...c,q:h.value};const r=h.selectionStart;x();const u=y("#conn-q",_());u?.focus(),u?.setSelectionRange(r,r)}),B("[data-conn]",e).forEach(r=>{const u=()=>{c={...c,mode:"detail",connection:r.dataset.conn},x(),_().scrollTop=0};r.addEventListener("click",u),r.addEventListener("keydown",g=>{(g.key==="Enter"||g.key===" ")&&(g.preventDefault(),u())})}),y("#conn-degraded-retry",e)?.addEventListener("click",()=>$(!1))}function de(e,s){const n=f[e]||0,a=I(s);return["none","read","write","admin"].map((i,d)=>`<div class="conn-step ${d<=n?"on":""} ${d===n?"cur":""} ${i!=="none"&&R[i]||""}">
        <span class="conn-step-dot"></span><span class="conn-step-lbl">${i==="none"?"None":a[i].title}</span>
      </div>`).join('<span class="conn-step-sep"></span>')}function H(e,s,n,a,i){const d=I(i)[e],m=f[e]<=f[s]&&s!=="none",h=f[e]===f[s],r=a||m;return`
      <button class="conn-role ${n===e?"sel":""} ${r?"dis":""}" data-lv="${e}" ${r?"disabled":""}>
        <span class="conn-role-check"><svg class="ico ico-xs"><use href="#i-check"/></svg></span>
        <span class="conn-role-ico ${R[e]}"><svg class="ico ico-sm"><use href="#${d.icon}"/></svg></span>
        <span class="conn-role-body">
          <span class="conn-role-head">
            <span class="conn-role-title">${d.title}</span>
            <span class="conn-role-tag">${h?"Your current level":m?"Included":d.tag}</span>
          </span>
          <span class="conn-role-line">${d.line}</span>
          <span class="conn-role-caps">${d.caps.map(u=>`<span class="conn-role-cap"><svg class="ico ico-xs"><use href="#i-check"/></svg>${o(u)}</span>`).join("")}</span>
        </span>
      </button>`}function pe(e,s){const n=T(s),a=Y(s),i=f[n]||0,d=["read","write","admin"].filter(t=>f[t]>i),m=(s.tools||[]).map(t=>t.name).filter(Boolean);let h=d[0]||null;const r=a?`
      <div class="conn-pending">
        <svg class="ico ico-sm"><use href="#i-clock"/></svg>
        <div>
          <div class="conn-pending-title">Access requested — awaiting your admin</div>
          <div class="conn-pending-sub">You asked for <b>${b(a,s)}</b> access${s.pending_request?.approval_id?` · request #${o(s.pending_request.approval_id)}`:""}. You'll get it here as soon as it's approved — no need to ask again.</div>
        </div>
      </div>`:d.length?`
      <div class="conn-sec-title">${i>0?"Request a higher level":"Request access"}</div>
      <div class="conn-sec-sub">Pick the smallest level that does the job — requests go to your admin for approval.</div>
      <div class="conn-roles">${d.map(t=>H(t,n,h,!1,s)).join("")}
        ${["read","write","admin"].filter(t=>f[t]<=i&&n!=="none").map(t=>H(t,n,null,!0,s)).join("")}
      </div>
      <div class="conn-just">
        <label for="conn-reason">Business justification <span class="conn-opt">the admin sees this</span></label>
        <textarea id="conn-reason" class="input conn-reason" rows="2" placeholder="Why do you need this access? e.g. Auditing failed orders for the Q3 finance review."></textarea>
      </div>
      <div class="conn-send-row">
        <button class="btn btn-primary btn-sm" id="conn-send">Send request</button>
        <span class="conn-send-msg" id="conn-send-msg"></span>
      </div>`:`<div class="conn-pending ok">
        <svg class="ico ico-sm"><use href="#i-check"/></svg>
        <div><div class="conn-pending-title">You have full access</div>
        <div class="conn-pending-sub">Admin is the highest level for this connection — nothing more to request.</div></div>
      </div>`,u={read:0,write:1,admin:2},g=[...s.tools||[]].filter(t=>t&&t.name).sort((t,l)=>(u[t.op_class]??3)-(u[l.op_class]??3)||t.name.localeCompare(l.name)),G=n==="none"?0:g.filter(t=>t.capability&&q(t.capability)==="none").length,k=g.filter(t=>t.requires_approval).length,ve=a?`
      <div class="cx-strip cx-strip-wait" aria-live="polite">${p("i-clock")}<div><b>Access requested — waiting for your admin.</b>
        <div class="cx-strip-sub">You asked for <b>${b(a,s)}</b>${s.pending_request?.approval_id?` · request #${o(s.pending_request.approval_id)}`:""}. It applies here as soon as it's approved — no need to ask again. Follow it in <a href="#" class="cx-link" id="conn-my-requests">My requests</a>.</div></div></div>`:n!=="none"?`
      <div class="cx-strip cx-strip-ok">${p("i-check")}<div>You have <b>${b(n,s)}</b> access.
        <div class="cx-strip-sub">Kryex Code uses ${o(s.connection)} in your chats within this level${s.approve_first?"; changes wait for your admin to approve them first":""}.</div></div></div>`:`
      <div class="cx-strip cx-strip-muted">${p("i-lock")}<div>You don't have access yet.
        <div class="cx-strip-sub">Request the level you need below — your admin sees it with your reason.</div></div></div>`;e.innerHTML=`
      <button class="conn-back" id="conn-back">${p("i-arrow-left")} Connections</button>
      <div class="cx-hero">
        ${W(s,56)}
        <div class="cx-hero-main">
          <div class="cx-hero-name">${o(s.connection)}</div>
          <div class="cx-hero-tag">${o(E(s))}${g.length?` · ${g.length} tool${g.length===1?"":"s"}`:""}</div>
        </div>
        <div class="cx-hero-act">${n==="none"?a?`<span class="cx-chip cx-chip-wait">${p("i-clock")}Requested</span>`:'<button class="btn btn-primary btn-sm" id="conn-jump-request">Request access</button>':`<span class="cx-chip kx-lvl kx-lvl-${n}">${o(b(n,s))}</span>`}</div>
      </div>
      ${ve}
      ${s.description?`<p class="cx-desc">${o(s.description)}</p>`:""}

      <h3 class="set-subhead cx-h3">Tools <span class="cx-count">${g.length}</span>${G?`<span class="cx-blocked-note">${G} outside your access</span>`:""}${k?`<span class="cx-blocked-note kx-asks-note">${k} ask${k===1?"s":""} your admin first</span>`:""}</h3>
      ${g.length?`<div class="cx-tools">${g.map(t=>{const l=n!=="none"&&t.capability&&q(t.capability)==="none",he=l?"Not in your access":t.requires_approval?"Asks your admin before it runs":t.description||t.name;return`<span class="cx-tool ${l?"blocked":""}" title="${o(he)}">
            <span class="cx-tool-dot cx-dot-${o(t.op_class||"read")}" aria-hidden="true"></span>${o(t.name)}${l?p("i-lock","ico cx-tool-lock"):t.requires_approval?p("i-clock","ico cx-tool-lock kx-tool-ask"):""}
          </span>`}).join("")}</div>
        <div class="cx-legend"><span><i class="cx-tool-dot cx-dot-read"></i>Reads</span><span><i class="cx-tool-dot cx-dot-write"></i>Changes things</span><span><i class="cx-tool-dot cx-dot-admin"></i>Deletes or high impact</span>${k?`<span>${p("i-clock","ico kx-legend-ico")}Asks your admin first</span>`:""}</div>`:`<div class="cx-muted">${n==="none"?"The tools show once you have access.":"No tools listed for this connection."}</div>`}

      <h3 class="set-subhead cx-h3">Your access</h3>
      <div class="conn-ladder">${de(n,s)}</div>

      <div class="conn-request" id="conn-request">${r}</div>

      <div class="cx-trust">${p("i-shield")}<div>Every call is authorized against your live access and recorded in your organization's audit log. Calls beyond your level are refused with a reason; your admin can change your access at any time and it applies within seconds.</div></div>

      <div class="cx-meta">
        <div><div class="cx-meta-k">Type</div><div class="cx-meta-v">${o(E(s))}</div></div>
        <div><div class="cx-meta-k">Your access</div><div class="cx-meta-v">${n==="none"?"None yet":o(b(n,s))}</div></div>
        <div><div class="cx-meta-k">Approval</div><div class="cx-meta-v">${s.approve_first?"Changes wait for your admin":k?`${k} tool${k===1?"":"s"} ask first`:"Runs immediately within your level"}</div></div>
        <div><div class="cx-meta-k">Governance</div><div class="cx-meta-v">Every call authorized &amp; audited</div></div>
      </div>`,y("#conn-jump-request",e)?.addEventListener("click",()=>y("#conn-request",e)?.scrollIntoView({behavior:"smooth",block:"start"})),y("#conn-my-requests",e)?.addEventListener("click",t=>{t.preventDefault(),window.__kryexOpenSettings?.("requests")}),y("#conn-back",e).addEventListener("click",()=>{c={...c,mode:"list"},x(),_().scrollTop=0});const U=B(".conn-role:not(.dis)",e);U.forEach(t=>t.addEventListener("click",()=>{h=t.dataset.lv,U.forEach(l=>l.classList.toggle("sel",l===t))}));const w=y("#conn-send",e);w&&w.addEventListener("click",async()=>{if(!h){j(e,"Pick an access level first.",!0);return}const t=(y("#conn-reason",e)?.value||"").trim();w.disabled=!0,w.innerHTML='<span class="kacc-spin" aria-hidden="true"></span>Sending…';try{const l=await se(s.connection,h,t);l&&(l.status==="pending"||l.status==="already_pending"||l.ok)?(L.set(s.connection,q(l.capability||h)),x()):(j(e,l&&(l.detail||l.message)||"Could not send the request.",!0),w.disabled=!1,w.textContent="Send request")}catch(l){j(e,l?.message||"Could not send the request.",!0),w.disabled=!1,w.textContent="Send request"}})}function j(e,s,n){const a=y("#conn-send-msg",e);a&&(a.textContent=s,a.className="conn-send-msg"+(n?" err":""))}function ue(e){if(!S())return;const s=_();s&&(s.innerHTML=`
      <div class="cx-head"><h2>Connections</h2></div>
      <div class="conn-empty cx-message">
        <svg class="ico conn-empty-ico"><use href="#i-alert"/></svg>
        <div class="conn-empty-title">Couldn't load your connections</div>
        <div class="conn-empty-sub">${o(e)}</div>
        <button class="btn btn-outline btn-sm" id="conn-retry" style="margin-top:10px">Try again</button>
      </div>`,y("#conn-retry",s)?.addEventListener("click",()=>{K(),$(!1)}))}function K(){const e=_();e&&(D(),e.innerHTML=`
      <div class="cx-head"><h2>Connections</h2></div>
      <div class="cx-sub">Databases, MCP servers and web access your admin set up.</div>
      <div class="cx-grid">${Array.from({length:4},()=>`
        <div class="cx-card cx-skel-card" aria-hidden="true">
          <span class="cx-skel" style="width:40px;height:40px;border-radius:10px"></span>
          <div style="flex:1;display:flex;flex-direction:column;gap:7px">
            <span class="cx-skel" style="width:40%;height:12px"></span>
            <span class="cx-skel" style="width:85%;height:10px"></span>
            <span class="cx-skel" style="width:30%;height:10px"></span>
          </div></div>`).join("")}</div>`)}window.addEventListener("kryex:settings-section-shown",e=>{if(e.detail?.section!=="connections"){F();return}c={mode:"list",tab:c.tab||"yours",q:""},v?x():K(),$(!1),oe()}),window.__kryexReloadConnections=()=>$(!1),window.addEventListener("kryex:online",()=>{S()&&$(!0)}),window.__kryexConnectionsSearchLabels=()=>v?[...v.granted||[],...v.no_access||[]].map(e=>e.connection).filter(Boolean):null,window.addEventListener("kryex:settings-preload",()=>{v||$(!0)})})();
