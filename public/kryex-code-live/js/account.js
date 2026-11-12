(()=>{const q=typeof window.kryex<"u";if(!q)return;const m=(e,t=document)=>t.querySelector(e),M=e=>window.kryex.log("info",`[account] ${e}`),W=e=>window.kryex.log("warn",`[account] ${e}`);function c(e){return String(e??"").replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t])}const s={state:null,details:null,detailsErr:"",pollTimer:null,confirming:"",busy:{},fieldStatus:{}},h='<span class="kacc-spin" aria-hidden="true"></span>',Y=e=>Object.keys(s.busy).some(t=>t.startsWith(e));async function f(e,t){if(!s.busy[e]){s.busy[e]=!0,v();try{return await t()}finally{delete s.busy[e],v()}}}function b(e,t,a,i,r){const l=!!s.busy[e];return`<button type="button" class="${r}${l?" kacc-busy":""}" ${i} ${l?'disabled aria-busy="true"':""}>${l?h+c(a):c(t)}</button>`}function _(e){const t=s.fieldStatus[e];return t==="saving"?`<span class="kacc-fstat" data-fstat="${e}" role="status">${h}Saving</span>`:t==="saved"?`<span class="kacc-fstat ok" data-fstat="${e}" role="status">Saved</span>`:t==="error"?`<span class="kacc-fstat err" data-fstat="${e}" role="status">Not saved</span>`:`<span class="kacc-fstat" data-fstat="${e}" role="status"></span>`}function $(e,t){s.fieldStatus[e]=t;const a=document.querySelector(`[data-fstat="${e}"]`);a&&(a.outerHTML=_(e)),clearTimeout(s[`fst_${e}`]),t==="saved"&&(s[`fst_${e}`]=setTimeout(()=>$(e,""),2200))}function E(){return window.__kryexCurrentSettingsSection?.()==="account"}function G(){s.pollTimer||(s.pollTimer=setInterval(()=>{if(!E()){O();return}k(!0)},3e3))}function O(){s.pollTimer&&(clearInterval(s.pollTimer),s.pollTimer=null)}async function k(e){try{const{body:t}=await window.__rpc("POST","/account/state",{}),a=!s.state||!s.state.signed_in;s.state=t,t.signed_in||(s.details=null),v(),t.signed_in&&(!s.details||!e)&&S(),e&&a&&t.signed_in&&(M("background sign-in landed (finished in the browser)"),window.__kryexReloadModels?.(),window.__kryexReloadAccount?.())}catch(t){W(`state load failed — ${t.message}`)}}async function S(){try{const{body:e}=await window.__rpc("POST","/account/details",{});if(e.signed_out){P("This device was signed out from another device.");return}if(!e.ok){s.detailsErr=e.error||"Could not load your account",v();return}s.details=e,s.detailsErr="",v(),window.__kryexReloadAccount?.(),j()}catch(e){s.detailsErr=e.message,v()}}async function j(){try{const{body:e}=await window.__rpc("POST","/code/org/content",{}),t=e&&!e.error?e:null;JSON.stringify(t)!==JSON.stringify(s.org)&&(s.org=t,v())}catch{}}function F(){const e=(s.org?.instructions?.content||"").trim();if(!e)return"";const t=(s.org?.skills||[]).length;return`
        <div class="set-row kacc-row-col">
          <div class="set-info">
            <div class="set-title">Your organization's instructions</div>
            <div class="set-desc">Set by your admin for everyone using Kryex at your organization. Kryex follows these first, then yours below.${t?` Your organization also shares ${t} skill${t===1?"":"s"} — see Settings › Memory › Skills.`:""}</div>
          </div>
          <div class="kacc-org-instr" tabindex="0" aria-label="Your organization's instructions (read-only)">${c(e)}</div>
        </div>`}function T(){return'<div class="kacc-msg" id="kacc-msg"></div>'}function C(e,t){const a=m("#kacc-msg");a&&(a.textContent=e||"",a.className="kacc-msg"+(t?" ok":e?" err":""))}function u(e,t){window.__kryexToast?window.__kryexToast(e,{level:t==="error"?"warn":"info",duration:t==="error"?8e3:3e3}):C(e,t!=="error")}const D=e=>{if(!e)return"—";const t=new Date(e);return isNaN(t)?"—":t.toLocaleString(void 0,{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"})},J=e=>{const t=e?new Date(e):null;return t&&!isNaN(t)?t.toLocaleDateString(void 0,{month:"long",day:"numeric",year:"numeric"}):"—"},Q=(e,t)=>{const a=String(e||"").trim();if(a){const i=a.split(/\s+/);return((i[0][0]||"")+(i.length>1?i[i.length-1][0]:"")).toUpperCase()}return String(t||"?").slice(0,2).toUpperCase()},V={admin:"Admin",org_admin:"Org admin",policy_admin:"Policy admin",team_admin:"Team admin",developer:"Member",auditor:"Auditor"},X={google:"Google",github:"GitHub",azure:"Microsoft",microsoft:"Microsoft",email:"email",apple:"Apple"};function Z(e){const t=String(e.label||"").trim(),a=String(e.platform||"").trim();return t&&a&&!t.toLowerCase().includes(a.toLowerCase())?`${t} (${a})`:t||(a?`Kryex Code (${a})`:"Kryex Code")}function I(e,t,a){return e?.avatar?`<span class="${a}"><img src="${c(e.avatar)}" alt=""></span>`:`<span class="${a}">${c(Q(e?.full_name,t))}</span>`}function x(e,t,a,i,r="btn btn-outline btn-sm"){const l=!!s.busy["signout:"+e],n=!l&&Y("signout:"),o=s.confirming===e;return l?`<button type="button" class="${r} kacc-busy" disabled aria-busy="true">${h}Signing out…</button>`:`<button type="button" class="${r}${o?" kacc-confirming":""}" data-signout-key="${c(e)}" ${i} ${n?"disabled":""}>${c(o?a:t)}</button>`}function v(){const e=m("#kacc-body");if(!e)return;const t=s.state;if(!t){e.innerHTML='<p class="kacc-sub">Could not reach the local backend.</p>';return}if(!t.signed_in&&t.oauth_pending){G(),e.innerHTML=`<div class="kacc-stage"><div class="kacc-form-panel-standalone">
        <img class="kacc-logo" src="assets/img/kryex-logo.png" alt="Kryex Labs">
        <h3 class="kacc-title">Waiting on your browser</h3>
        <p class="kacc-sub">Finish signing in on the page that just opened.</p>
        <div class="kacc-waiting"><span class="kacc-spinner"></span> Kryex signs you in automatically</div>
        <div class="kacc-row"><button type="button" class="btn btn-outline btn-sm" data-cancel-wait>Cancel</button></div>${T()}
      </div></div>`,R(e);return}if(O(),!t.signed_in){e.innerHTML=`<div class="kacc-stage"><div class="kacc-shellcard">
        <div class="kacc-banner">
          <div class="kacc-banner-fx"></div>
          <div class="kacc-banner-head">
            <img class="kacc-logo" src="assets/img/kryex-logo.png" alt="Kryex Labs">
            <div>
              <h3 class="kacc-brand-title">Kryex Account</h3>
              <p class="kacc-brand-sub">Free models, zero API keys.</p>
            </div>
          </div>
          <div class="kacc-feature-row">
            <div class="kacc-feature"><span class="kacc-feature-ico"><svg class="ico ico-sm"><use href="#i-check"/></svg></span><span>Free Kryex-hosted models out of the box</span></div>
            <div class="kacc-feature"><span class="kacc-feature-ico"><svg class="ico ico-sm"><use href="#i-check"/></svg></span><span>No API key setup needed to get started</span></div>
            <div class="kacc-feature"><span class="kacc-feature-ico"><svg class="ico ico-sm"><use href="#i-check"/></svg></span><span>Your own configured models and keys always stay local</span></div>
          </div>
        </div>
        <div class="kacc-panel-row kacc-panel-row-solo">
          <div class="kacc-illustration">
            <div class="kacc-hello">
              <h4 class="kacc-hello-title">Welcome</h4>
              <p class="kacc-hello-sub">Sign in or create an account — opens in your browser.</p>
            </div>
            <div class="kacc-hologram" aria-hidden="true">
              <div class="kacc-holo-glow"></div>
              <div class="kacc-holo-beam"></div>
              <img class="kacc-holo-logo" src="assets/img/kryex-logo.png" alt="">
              <div class="kacc-holo-base"></div>
            </div>
          </div>
          <div class="kacc-form-panel kacc-form-panel-solo">
            ${t.locked?`<div class="kacc-notice">You're still signed in${t.email?` as ${c(t.email)}`:""}, but macOS hasn't let Kryex open your saved sign-in yet. Click “Allow Keychain access” in the banner, then choose “Always Allow”. Signing in again here also works.</div>`:""}
            ${!t.locked&&(t.session_ended?.message||s.signedOutNotice)?`<div class="kacc-notice">${c(t.session_ended?.message||s.signedOutNotice)}</div>`:""}
            <button type="button" class="kacc-primary" data-signin-browser>Sign in</button>
            <p class="kacc-sub" style="margin-top:12px;text-align:center;">Email, Google, Microsoft — pick any on the page that opens.</p>
            ${T()}
          </div>
        </div>
      </div></div>`,R(e);return}s.signedOutNotice="";const a=t.account;s.details||(s.fieldStatus={});const i=s.details,r=i?.profile||{},l=i?.local||{full_name:a.full_name,display_name:a.display_name,name:a.name,avatar:a.avatar},n=!!a.suspended,o=n?"suspended":a.tier==="pro"?"pro":a.tier==="enterprise"?"ent":"free",p=n?"Suspended":a.tier,y=!i&&!s.detailsErr,g=i?"":"disabled",re=i?.work_roles||[],L=r.work_role||"",B=L.startsWith("Other: ")?"Other":L,le=L.startsWith("Other: ")?L.slice(7):"",K=i?.sessions||[],de=K.filter(d=>!d.current),N=X[r.sign_in_provider]||r.sign_in_provider||"";e.innerHTML=`<div class="kacc-signed-in kacc-v2">
      <div class="kacc-hero">
        ${I(l,a.email,"kacc-hero-avatar")}
        <div class="kacc-hero-id">
          <div class="kacc-hero-name">${c(l.name||a.email.split("@")[0])}</div>
          <div class="kacc-hero-meta">
            <span>${c(a.email)}</span>
            <span class="kacc-tier kacc-tier-${o}">${c(p)}</span>
            ${N&&N!=="email"?`<span class="kacc-via">Signed in with ${c(N)}</span>`:""}
          </div>
        </div>
      </div>
      ${n?`<div class="kacc-suspended-banner">This account has been suspended, so Kryex-provided models are unavailable. If you think this is a mistake, email support@kryexlabs.com (or ask your organization's admin, if you have one). You can still use your own configured models.</div>`:""}
      ${s.detailsErr?`<div class="kacc-warn">${c(s.detailsErr)} <button type="button" class="btn btn-outline btn-sm" data-retry>Try again</button></div>`:""}

      <h3 class="set-subhead">Profile</h3>
      <div class="kacc-card">
        <div class="set-row">
          <div class="set-info"><div class="set-title">Profile photo</div><div class="set-desc">PNG, JPEG, or WebP, up to 10 MB.</div></div>
          <div class="set-ctl kacc-photo-ctl">
            <span class="kacc-photo-wrap${s.busy.photo||s.busy.photoRemove?" busy":""}">${I(l,a.email,"kacc-photo")}${s.busy.photo||s.busy.photoRemove?`<span class="kacc-photo-busy">${h}</span>`:""}</span>
            ${b("photo",l.avatar?"Change":"Upload","Uploading…",`data-photo-pick ${g} ${s.busy.photoRemove?"disabled":""}`,"btn btn-outline btn-sm")}
            ${l.avatar?b("photoRemove","Remove","Removing…",`data-photo-remove ${g} ${s.busy.photo?"disabled":""}`,"btn btn-ghost btn-sm"):""}
            <input type="file" id="kacc-photo-file" accept="image/png,image/jpeg,image/webp" hidden>
          </div>
        </div>
        <div class="set-row">
          <div class="set-info"><label class="set-title" for="kacc-fullname">Full name</label></div>
          <div class="set-ctl"><input type="text" id="kacc-fullname" class="kacc-field" maxlength="80" autocomplete="name"
            value="${c(r.full_name??l.full_name??"")}" placeholder="${y?"Loading…":"Your name"}" ${g} data-profile-field="full_name">${_("full_name")}</div>
        </div>
        <div class="set-row">
          <div class="set-info"><label class="set-title" for="kacc-callme">What should Kryex call you?</label></div>
          <div class="set-ctl"><input type="text" id="kacc-callme" class="kacc-field" maxlength="40"
            value="${c(r.display_name??l.display_name??"")}" placeholder="${y?"Loading…":"e.g. your first name"}" ${g} data-profile-field="display_name">${_("display_name")}</div>
        </div>
        <div class="set-row">
          <div class="set-info"><label class="set-title" for="kacc-work">What best describes your work?</label></div>
          <div class="set-ctl"><select id="kacc-work" class="kacc-field kacc-select" ${g} data-profile-field="work_role">
            <option value="">Select</option>
            ${re.map(d=>`<option value="${c(d)}" ${B===d?"selected":""}>${c(d)}</option>`).join("")}
          </select>${_("work_role")}</div>
        </div>
        <div class="set-row kacc-work-other-row" style="${B==="Other"?"":"display:none"}">
          <div class="set-info"><label class="set-title" for="kacc-work-other">Tell us what you do</label>
            <div class="set-desc">Kryex uses this to pitch its answers to your field.</div></div>
          <div class="set-ctl"><input type="text" id="kacc-work-other" class="kacc-field" maxlength="50" autocomplete="organization-title"
            value="${c(le)}" placeholder="e.g. Scientist, lawyer, musician" ${g}><span class="kacc-fstat" aria-hidden="true"></span></div>
        </div>
        <div class="set-row">
          <div class="set-info"><label class="set-title" for="kacc-reply">How should Kryex reply?</label>
            <div class="set-desc">Applies in every chat, on every device.</div></div>
          <div class="set-ctl"><select id="kacc-reply" class="kacc-field kacc-select" ${g} data-profile-field="reply_style">
            ${[["default","Balanced (default)"],["concise","Short and direct"],["detailed","Thorough, with explanations"]].map(([d,ue])=>`<option value="${d}" ${(r.reply_style||"default")===d?"selected":""}>${ue}</option>`).join("")}
          </select>${_("reply_style")}</div>
        </div>
        ${F()}
        <div class="set-row kacc-row-col">
          <div class="set-info">
            <label class="set-title" for="kacc-instr">Instructions for Kryex</label>
            <div class="set-desc">Kryex keeps these in mind in every chat on every device, within your organization's rules.</div>
          </div>
          <textarea id="kacc-instr" class="kacc-field kacc-textarea" maxlength="4000" rows="4" ${g}
            placeholder="e.g. Keep answers short. I work mostly in TypeScript and Python.">${c(r.instructions||"")}</textarea>
          <div class="kacc-instr-foot">
            <span class="kacc-count" id="kacc-instr-count">${(r.instructions||"").length} / 4000</span>
            ${b("instr","Save","Saving…",`data-save-instr ${s.busy.instr||s.instrDirty?"":"hidden"}`,"btn btn-primary btn-sm")}
          </div>
        </div>
      </div>

      <h3 class="set-subhead">Account</h3>
      <div class="kacc-card">
        <div class="set-row">
          <div class="set-info"><div class="set-title">Log out of all devices</div><div class="set-desc">Signs you out everywhere, this device included.</div></div>
          <div class="set-ctl">${x("all","Log out","Confirm log out",`data-signout-scope="all" ${g}`)}</div>
        </div>
        <div class="set-row">
          <div class="set-info"><div class="set-title">Your role</div></div>
          <div class="set-ctl"><span class="kacc-pill">${c(i?V[i.role]||i.role:"…")}</span></div>
        </div>
        ${i?.organization?.name?`<div class="set-row">
          <div class="set-info"><div class="set-title">Organization</div></div>
          <div class="set-ctl kacc-val">${c(i.organization.name)}</div>
        </div>`:""}
        ${i?.team||i?.groups?.length?`<div class="set-row">
          <div class="set-info"><div class="set-title">Team</div></div>
          <div class="set-ctl kacc-val">${c([i.team,...i.groups||[]].filter(Boolean).join(" · "))}</div>
        </div>`:""}
        ${i?.organization?.id?`<div class="set-row">
          <div class="set-info"><div class="set-title">Organization ID</div></div>
          <div class="set-ctl"><button type="button" class="kacc-mono" data-copy="${c(i.organization.id)}" title="Copy">${c(i.organization.id)}</button></div>
        </div>`:""}
        ${r.member_since?`<div class="set-row">
          <div class="set-info"><div class="set-title">Member since</div></div>
          <div class="set-ctl kacc-val">${c(J(r.member_since))}</div>
        </div>`:""}
      </div>

      <h3 class="set-subhead">Models included with your plan</h3>
      <div class="kacc-chips">${a.gateway_models.length?a.gateway_models.map(d=>`<span class="kacc-chip">${c(d)}</span>`).join(""):'<span class="kacc-hint">None yet — try Sync below</span>'}</div>

      <div class="kacc-sess-head">
        <h3 class="set-subhead">Active sessions</h3>
        ${de.length?x("others","Sign out of other devices","Confirm sign out",'data-signout-scope="others"',"btn btn-ghost btn-sm"):""}
      </div>
      <div class="kacc-card kacc-sessions">
        ${y?`<div class="kacc-hint kacc-loading">${h}Loading your devices…</div>`:K.length?`
        <table class="kacc-table">
          <thead><tr><th>Device</th><th>IP address</th><th>Created</th><th>Updated</th><th><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>${K.map(d=>`<tr>
            <td><span class="kacc-dev">${c(Z(d))}</span>
              ${d.current?'<span class="kacc-current">Current</span>':""}
              ${d.blocked?'<span class="kacc-blocked" title="Your admin blocked this device">Blocked</span>':""}
              ${d.app_version?`<span class="kacc-ver">v${c(d.app_version)}</span>`:""}</td>
            <td class="kacc-muted">${c(d.ip||"—")}</td>
            <td class="kacc-muted">${c(D(d.created_at))}</td>
            <td class="kacc-muted">${c(D(d.updated_at))}</td>
            <td class="kacc-td-act">${d.current?"":x("dev:"+d.device_id,"Sign out","Confirm",`data-signout-device="${c(d.device_id)}"`,"btn btn-ghost btn-sm")}</td>
          </tr>`).join("")}</tbody>
        </table>`:'<div class="kacc-hint" style="padding:14px 16px">No devices to show.</div>'}
      </div>

      <h3 class="set-subhead">This device</h3>
      <div class="kacc-card">
        <div class="set-row">
          <div class="set-info">
            <div class="set-title">Sync account</div>
            <div class="set-desc">Pull your latest plan, models and profile from Kryex Cloud.${n?"":` License renews in ~${c(a.license_hours_left)}h.`}</div>
          </div>
          <div class="set-ctl">${b("sync","Sync","Syncing…","data-refresh","btn btn-outline btn-sm")}</div>
        </div>
        <div class="set-row">
          <div class="set-info">
            <div class="set-title">Reset learned model behaviour</div>
            <div class="set-desc">Kryex notes what it observes about models (for example a model that once refused an image). If a model seems wrongly limited, this clears those notes so they are re-learned. Your keys, sessions and settings are not touched.</div>
          </div>
          <div class="set-ctl">${b("reset-learned","Reset","Resetting…","data-reset-learned","btn btn-outline btn-sm")}</div>
        </div>
        <div class="set-row">
          <div class="set-info"><div class="set-title">Sign out</div><div class="set-desc">Sign out of your Kryex account on this device.</div></div>
          <div class="set-ctl">${x("this","Sign out","Confirm sign out","data-signout","btn btn-danger btn-sm")}</div>
        </div>
      </div>
      ${T()}
    </div>`,R(e),ee(e)}function R(e){e.querySelector("[data-signin-browser]")?.addEventListener("click",ie),e.querySelector("[data-cancel-wait]")?.addEventListener("click",ne),e.querySelector("[data-refresh]")?.addEventListener("click",oe),e.querySelector("[data-reset-learned]")?.addEventListener("click",()=>f("reset-learned",async()=>{try{const{body:t}=await window.__rpc("POST","/account/reset-learned",{});t.ok?(window.__kryexReloadModels?.(),u(t.cleared?.length?"Learned model behaviour reset":"Nothing learned to reset","success")):u(t.error||"Reset failed","error")}catch(t){u(`Reset failed — ${t.message}`,"error")}}))}function ee(e){e.querySelector("[data-retry]")?.addEventListener("click",()=>{s.detailsErr="",v(),S()}),e.querySelectorAll("input[data-profile-field]").forEach(n=>{const o=()=>w(n.dataset.profileField,n.value);n.addEventListener("blur",o),n.addEventListener("keydown",p=>{p.key==="Enter"&&(p.preventDefault(),n.blur())})});const t=e.querySelector(".kacc-work-other-row"),a=e.querySelector("#kacc-work-other");if(e.querySelector("#kacc-work")?.addEventListener("change",n=>{const o=n.target.value;if(t&&(t.style.display=o==="Other"?"":"none"),o==="Other"){const p=(a?.value||"").trim();w("work_role",p?`Other: ${p}`:"Other"),setTimeout(()=>a?.focus(),0)}else w("work_role",o)}),a){const n=()=>{const o=a.value.trim();w("work_role",o?`Other: ${o}`:"Other")};a.addEventListener("blur",n),a.addEventListener("keydown",o=>{o.key==="Enter"&&(o.preventDefault(),a.blur())})}e.querySelector("#kacc-reply")?.addEventListener("change",n=>w("reply_style",n.target.value));const i=e.querySelector("#kacc-instr"),r=e.querySelector("[data-save-instr]");if(i&&r){const n=s.details?.profile?.instructions||"";s.instrDraft!=null&&(i.value=s.instrDraft,m("#kacc-instr-count").textContent=`${i.value.length} / 4000`),i.addEventListener("input",()=>{m("#kacc-instr-count").textContent=`${i.value.length} / 4000`,s.instrDraft=i.value,s.instrDirty=i.value!==n,r.hidden=!s.instrDirty}),r.addEventListener("click",()=>f("instr",async()=>{await w("instructions",i.value,!0)&&(s.instrDraft=null,s.instrDirty=!1,u("Instructions saved","success"))}))}const l=e.querySelector("#kacc-photo-file");e.querySelector("[data-photo-pick]")?.addEventListener("click",()=>l?.click()),l?.addEventListener("change",()=>{l.files?.[0]&&se(l.files[0]),l.value=""}),e.querySelector("[data-photo-remove]")?.addEventListener("click",ae),e.querySelectorAll("[data-copy]").forEach(n=>n.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(n.dataset.copy),u("Copied","success")}catch{}})),e.querySelectorAll("[data-signout-key]").forEach(n=>n.addEventListener("click",()=>{const o=n.dataset.signoutKey;if(s.confirming!==o){s.confirming=o,v(),clearTimeout(s.confirmTimer),s.confirmTimer=setTimeout(()=>{s.confirming===o&&(s.confirming="",v())},4e3);return}s.confirming="",o==="this"?H():A(o==="all"?{scope:"all"}:o==="others"?{scope:"others"}:{scope:"one",device_id:n.dataset.signoutDevice},o)}))}async function w(e,t,a){const i=s.details;if(!i)return!1;const r=(i.profile||{})[e]??"";if(String(t).trim()===String(r).trim()&&e!=="instructions")return!0;const l=e!=="instructions";l&&$(e,"saving");try{const{body:n}=await window.__rpc("POST","/account/profile",{[e]:t});if(!n.ok)return l&&$(e,"error"),u(n.error||"Could not save","error"),!1;if(i.profile={...i.profile||{},[e]:String(t).trim()},i.local={...i.local||{},full_name:n.full_name,display_name:n.display_name,name:n.name,avatar:n.avatar??i.local?.avatar},l?$(e,"saved"):a||u("Saved","success"),e==="full_name"){const o=document.querySelector(".kacc-hero-name");o&&(o.textContent=i.local.name||o.textContent),window.__kryexReloadAccount?.()}return!0}catch(n){return l&&$(e,"error"),u(`Could not save — ${n.message}`,"error"),!1}}function te(e){return new Promise((t,a)=>{if(!/^image\/(png|jpeg|webp)$/.test(e.type)){a(new Error("Use a PNG, JPEG or WebP image."));return}if(e.size>10*1024*1024){a(new Error("That image is over 10 MB."));return}const i=URL.createObjectURL(e),r=new Image;r.onload=()=>{const n=Math.min(r.naturalWidth,r.naturalHeight),o=document.createElement("canvas");o.width=256,o.height=256;const p=o.getContext("2d");p.imageSmoothingQuality="high",p.drawImage(r,(r.naturalWidth-n)/2,(r.naturalHeight-n)/2,n,n,0,0,256,256),URL.revokeObjectURL(i);let y=o.toDataURL("image/webp",.9);y.startsWith("data:image/webp")||(y=o.toDataURL("image/png")),t(y)},r.onerror=()=>{URL.revokeObjectURL(i),a(new Error("That image couldn't be read."))},r.src=i})}function se(e){return f("photo",async()=>{try{const t=await te(e),{body:a}=await window.__rpc("POST","/account/avatar",{data:t});if(!a.ok){u(a.error||"Could not save your photo","error");return}s.details&&(s.details.local={...s.details.local||{},...a}),window.__kryexReloadAccount?.(),u("Photo updated","success")}catch(t){u(t.message,"error")}})}function ae(){return f("photoRemove",async()=>{try{const{body:e}=await window.__rpc("POST","/account/avatar-remove",{});if(!e.ok){u(e.error||"Could not remove your photo","error");return}s.details&&(s.details.local={...s.details.local||{},...e}),window.__kryexReloadAccount?.()}catch(e){u(e.message,"error")}})}function A(e,t){return f("signout:"+t,async()=>{try{const{body:a}=await window.__rpc("POST","/account/sessions-signout",e);if(!a.ok){u(a.error||"Could not sign out","error");return}if(a.this_device){P("");return}u(a.signed_out===1?"Signed out of that device":`Signed out of ${a.signed_out} devices`,"success"),await S()}catch(a){u(`Could not sign out — ${a.message}`,"error")}})}function P(e){s.details=null,s.signedOutNotice=e||"",window.__kryexReloadModels?.(),window.__kryexReloadAccount?.(),k()}async function ie(){const e=m("[data-signin-browser]");e&&(e.disabled=!0,e.innerHTML=h+"Opening browser…",e.setAttribute("aria-busy","true")),s.signedOutNotice="";try{const{body:t}=await window.__rpc("POST","/account/signin-browser",{});if(!t.ok){C(t.error||"Could not start sign-in",!1),e&&(e.disabled=!1,e.textContent="Sign in");return}window.__hostCommand({command:"openExternalUrl",url:t.url}),k()}catch(t){C(`Sign-in failed — ${t.message}`,!1),e&&(e.disabled=!1,e.textContent="Sign in")}}function ne(){s.state={signed_in:!1},v()}function oe(){return f("sync",async()=>{try{const{body:e}=await window.__rpc("POST","/account/refresh",{});e.ok?(window.__kryexReloadModels?.(),window.__kryexReloadAccount?.(),await S(),u("Account synced","success"),k(!0)):u(e.error||"Sync failed","error")}catch(e){u(`Sync failed — ${e.message}`,"error")}})}function H(){return f("signout:this",async()=>{try{await window.__rpc("POST","/account/signout",{}),M("signed out"),P("")}catch(e){u(`Sign out failed — ${e.message}`,"error")}})}async function z(){try{const{body:e}=await window.__rpc("POST","/account/signed-out-notice",{});if(e.signed_out_elsewhere||e.notice?.message){s.signedOutNotice=e.notice?.message||"This device was signed out from another device. Sign in again to continue.",E()&&v();const t=e.notice?.at||0;(e.signed_out_elsewhere||t&&t!==s.noticeShownAt)&&(s.noticeShownAt=t,window.__kryexToast?.(e.notice?.reason==="refresh_invalid"?"Your Kryex session ended — sign in again":"Signed out of Kryex from another device",{level:"info",duration:6e3})),window.__kryexReloadModels?.(),window.__kryexReloadAccount?.()}}catch{}}function ce(){const e=m("#settings-content");e&&(e.innerHTML='<div class="kacc-shell"><h2>Account</h2><div id="kacc-body" class="kacc-body-fill"><p class="kacc-sub">Loading…</p></div></div>',s.confirming="",z().then(()=>k()))}window.addEventListener("kryex:settings-section-shown",e=>{e.detail?.section==="account"?ce():O()}),window.addEventListener("kryex:backend-ready",()=>setTimeout(z,1500)),window.addEventListener("kryex:deep-link",()=>{k(!0),window.__kryexReloadAccount?.()}),window.addEventListener("kryex:online",()=>{E()&&s.state?.signed_in&&(s.detailsErr||!s.details)&&(s.detailsErr="",S())});const U="https://github.com/Kryex-labs/kryex-code-releases/releases";window.__kryexOpenChangelog=()=>{document.querySelectorAll(".popover").forEach(e=>e.classList.remove("open")),q?window.__hostCommand?.({command:"openExternalUrl",url:U}):window.open(U,"_blank","noopener")},document.getElementById("menu-changelog")?.addEventListener("click",()=>window.__kryexOpenChangelog()),document.getElementById("menu-signout")?.addEventListener("click",()=>{document.querySelectorAll(".popover").forEach(e=>e.classList.remove("open")),H()})})();
