(()=>{const l=(e,t=document)=>t.querySelector(e),h=()=>l("#settings-content"),i=e=>String(e??"").replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t]);let n=null,o=null,c=!1;const p=typeof window.kryex<"u",d={url:"https://kryex.your-company.com",source:"user",locked:!1,detail:"Configured on this machine.",policy_path:"C:\\ProgramData\\Kryex\\policy.json",config_path:"%APPDATA%/Kryex/gateway.json",signed_in:!0,email:"you@your-company.com",is_builtin:!1,health:{state:"ok",reachable:!0,detail:"current"}},g=async(e,t)=>{if(p){const{body:s}=await window.__rpc("POST",`/gateway/${e}`,t||{});return s}return await new Promise(s=>setTimeout(s,180)),e==="status"?structuredClone(d):e==="test"?{ok:!0,url:t?.url||"",reachable:!0,authenticated:!0,stage:"ready",detail:"Connected. Gateway is reachable and your sign-in is valid."}:e==="save"?(d.url=t?.url||d.url,d.source="user",d.is_builtin=!1,{ok:!0,url:d.url,detail:"Gateway saved."}):{ok:!0}},f={policy:"Managed by your organization",env:"Set by environment variable",user:"Configured on this machine",builtin:"Built-in default"};async function y(){try{n=await g("status"),u()}catch(e){const t=h();if(!t)return;t.innerHTML=`<div class="conn-head"><div><h2>Gateway</h2></div></div>
        <div class="conn-empty">
          <svg class="ico conn-empty-ico"><use href="#i-alert"/></svg>
          <div class="conn-empty-title">Couldn't read gateway settings</div>
          <div class="conn-empty-sub">${i(e.message||"Unknown error")}</div>
        </div>`}}function b(){const e=n.health||{},t=!!n.signed_in;let s="ok",a="Connected",r="";return t?e.state==="connecting"?(s="warn",a="Connecting…",r="Contacting your gateway for the first time since startup. This usually takes a moment."):e.state==="unreachable"?(s="err",a="Gateway unreachable",r=(e.detail||"Could not reach the gateway.")+" Governed connections are unavailable until this is resolved."):e.state==="stale"?(s="warn",a="Refresh failing",r=e.detail||"Serving a cached answer; refreshes are failing."):e.state==="none"?(s="ok",a="Connected",r="No governed connections have been granted to you yet."):r=`Signed in as ${i(n.email||"your account")}.`:(s="warn",a="Not signed in",r="The gateway is set, but you need to sign in before governed connections work."),`<div class="gw-status gw-${s}">
        <svg class="ico ico-sm"><use href="#i-${s==="ok"?"check":"alert"}"/></svg>
        <div><div class="gw-status-title">${i(a)}</div>
             <div class="gw-status-sub">${r}</div></div>
      </div>`}function m(){if(!o)return"";const e=o,t=e.reachable?e.authenticated?"ok":"warn":"err",s=e.reachable?e.authenticated?"Connection successful":"Reachable — sign-in needed":"Could not connect";return`<div class="gw-status gw-${t}" style="margin-top:12px">
        <svg class="ico ico-sm"><use href="#i-${t==="ok"?"check":"alert"}"/></svg>
        <div><div class="gw-status-title">${i(s)}</div>
             <div class="gw-status-sub">${i(e.detail||"")}</div></div>
      </div>`}function u(){const e=h();if(!e||!n)return;const t=!!n.locked,s=f[n.source]||n.source;e.innerHTML=`
      <div class="conn-head">
        <div>
          <h2>Gateway</h2>
          <p class="conn-caption">Kryex runs entirely inside your organization's own environment. Your admin deploys the Kryex Gateway and gives you its URL — it handles sign-in, model access, governed databases, and usage. Nothing routes through Kryex.</p>
        </div>
      </div>

      ${b()}

      <div class="gw-card">
        <label class="gw-label" for="gw-url">Gateway URL</label>
        <div class="gw-row">
          <input id="gw-url" class="gw-input" type="text" spellcheck="false"
                 autocomplete="off" placeholder="https://kryex.your-company.com"
                 value="${i(n.url||"")}" ${t?"disabled":""}>
          <button class="btn btn-outline btn-sm" id="gw-test" ${t?"disabled":""}>Test</button>
          <button class="btn btn-primary btn-sm" id="gw-save" ${t?"disabled":""}>Save</button>
        </div>
        <div class="gw-source">
          <span class="gw-chip ${t?"gw-chip-lock":""}">${i(s)}</span>
          <span class="gw-source-detail">${i(n.detail||"")}</span>
        </div>
        ${m()}
        ${t?`
          <div class="gw-note">Your IT team set this centrally, so it can't be changed here. Contact them if you need a different gateway.</div>`:""}
        ${n.is_builtin?`
          <div class="gw-note">This is the Kryex Labs gateway, already set up for you: sign-in, models and usage work as they are. Only change it if your organization gave you its own gateway URL.</div>`:""}
      </div>

      <div class="gw-help">
        <div class="gw-help-title">How this works</div>
        <ol class="gw-help-list">
          <li>Your admin deploys the Kryex Gateway into your company's environment (AWS, Azure, on-prem — anywhere) and shares its URL.</li>
          <li>Paste that URL above and press Test. Testing changes nothing; it just checks the gateway answers.</li>
          <li>Press Save, then sign in. Sign-ins are issued by your gateway, so switching gateways always requires signing in again.</li>
          <li>Your admin grants database and web access in the Kryex Admin console. Grants appear under Connections within seconds — no restart.</li>
        </ol>
        <div class="gw-help-title" style="margin-top:16px">For IT administrators</div>
        <p class="gw-help-p"><span>To set this for everyone and prevent changes, deploy a policy file via MDM/Intune/Jamf/GPO to this location:</span> <code class="gw-code">${i(n.policy_path||"")}</code></p>
        <p class="gw-help-p">With these contents:</p>
        <pre class="gw-pre">{ "gateway_url": "https://kryex.your-company.com" }</pre>
        <p class="gw-help-p"><span>A policy file overrides the environment variable, this setting, and the default, and locks the field.</span> <span>Per-user setting is stored at:</span> <code class="gw-code">${i(n.config_path||"")}</code>.</p>
      </div>`;const a=l("#gw-url");a?.addEventListener("input",()=>{o&&(o=null,u(),l("#gw-url")?.focus())}),l("#gw-test")?.addEventListener("click",()=>v()),l("#gw-save")?.addEventListener("click",()=>k()),a?.addEventListener("keydown",r=>{r.key==="Enter"&&v()})}function w(e,t,s){const a=l(e);a&&(a.disabled=t,t?(a.dataset.prev=a.textContent,a.textContent=s):a.dataset.prev&&(a.textContent=a.dataset.prev))}async function v(){if(!c){c=!0,w("#gw-test",!0,"Testing…");try{o=await g("test",{url:l("#gw-url")?.value||""})}catch(e){o={reachable:!1,authenticated:!1,detail:e.message||"Test failed."}}finally{c=!1,u()}}}async function k(){if(c)return;const e=l("#gw-url")?.value||"";c=!0,w("#gw-save",!0,"Saving…");try{const t=await g("save",{url:e});t.ok?(o={reachable:!0,authenticated:!1,detail:t.detail},window.__kryexReloadAccount?.(),window.__kryexReloadConnections?.()):o={reachable:!1,authenticated:!1,detail:t.detail},await y()}catch(t){o={reachable:!1,authenticated:!1,detail:t.message||"Could not save."},u()}finally{c=!1}}window.addEventListener("kryex:settings-section-shown",e=>{e.detail?.section==="gateway"&&(o=null,y())}),window.__kryexReloadGateway=y})();
