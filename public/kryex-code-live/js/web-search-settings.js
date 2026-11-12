(()=>{const n=(t,e=document)=>e.querySelector(t),y=()=>n("#settings-content"),c=t=>String(t??"").replace(/[&<>"']/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[e]),b=typeof window.kryex<"u",g=[["auto","Auto"],["brave","Brave Search API"],["tavily","Tavily"],["searxng","SearXNG URL"],["free","Free engines only"]],_={auto:"Uses any key you saved (Brave first, then Tavily, then SearXNG), then the free public engines.",brave:"Your Brave Search API key. Free and paid plans at api.search.brave.com.",tavily:"Your Tavily API key, from app.tavily.com.",searxng:"A SearXNG instance you or your team run, for example https://search.your-company.com",free:"Only the free public engines (DuckDuckGo, Brave web, Startpage, …). No key needed; they can rate-limit."},o={provider:"auto",brave_key_set:!1,tavily_key_set:!1,brave_key_masked:"",tavily_key_masked:"",searxng_url:"",keys_encrypted_at_rest:!0,org:{available:!1,provider:null,label:"",state:"off",detail:""}},u=async(t,e)=>{if(b){const{body:s}=await window.__rpc("POST",`/websearch/${t}`,e||{});return s}return await new Promise(s=>setTimeout(s,150)),t==="status"?structuredClone(o):t==="save"?(e.provider&&(o.provider=e.provider),e.brave_api_key&&(o.brave_key_set=!0,o.brave_key_masked="••••••••"+e.brave_api_key.slice(-4)),e.tavily_api_key&&(o.tavily_key_set=!0,o.tavily_key_masked="••••••••"+e.tavily_api_key.slice(-4)),e.searxng_url!==void 0&&(o.searxng_url=e.searxng_url),{ok:!0,status:structuredClone(o)}):t==="remove"?(e.what==="brave"&&(o.brave_key_set=!1,o.brave_key_masked=""),e.what==="tavily"&&(o.tavily_key_set=!1,o.tavily_key_masked=""),e.what==="searxng"&&(o.searxng_url=""),{ok:!0,status:structuredClone(o)}):t==="test"?{ok:!0,provider:e.provider,results:1,took_ms:420}:{ok:!1}};let a=null,i=null,l=null,d=!1;const w=()=>window.__kryexCurrentSettingsSection?.()==="websearch";async function k(){try{a=await u("status"),i===null&&(i=a.provider||"auto"),v()}catch(t){const e=y();if(!e||!w())return;e.innerHTML=`<h2>Web search</h2><div class="gw-status gw-err"><svg class="ico ico-sm"><use href="#i-alert"/></svg>
        <div><div class="gw-status-title">Couldn't read web search settings</div>
        <div class="gw-status-sub">${c(t.message||"Unknown error")}</div></div></div>`}}function m(){const t=a?.org;if(!t||!t.available)return"";const e=t.state==="paused";return`<div class="set-row ws-org-row"><div class="set-info">
        <div class="set-title">Organization search</div>
        <div class="set-desc"><div class="gw-status gw-${e?"warn":"ok"}" data-ws-org>
          <svg class="ico ico-sm"><use href="#i-${e?"alert":"check"}"/></svg>
          <div><div class="gw-status-title">${c(t.label||"Organization search via Kryex Server")} — ${e?"paused":"active"}</div>
               <div class="gw-status-sub">Your admin set up search for your organization; it is used first and its key never reaches this computer.
               The settings below are your fallback.${t.detail?" "+c(t.detail):""}</div></div>
        </div></div></div></div>`}function $(t){return t==="brave"?{set:a.brave_key_set,masked:a.brave_key_masked,label:"Brave Search API key"}:t==="tavily"?{set:a.tavily_key_set,masked:a.tavily_key_masked,label:"Tavily API key"}:null}function S(){const t=i,e=$(t);if(e)return`<div class="set-row"><div class="set-info"><div class="set-title">Search API key</div>
          <div class="set-desc">${e.set?`Saved: <code class="gw-code" data-ws-masked>${c(e.masked)}</code> · stored encrypted on this computer. Type a new key to replace it.`:`${c(e.label)} — stored encrypted on this computer, never shown again in full.`}</div>
          <div class="gw-row ws-row">
            <input id="ws-key" class="gw-input" type="password" autocomplete="off" spellcheck="false"
                   placeholder="${e.set?"Saved — enter a new key to replace":"Paste your API key"}">
            ${e.set?`<button class="btn btn-outline btn-sm" id="ws-remove" data-what="${t}">Remove</button>`:""}
          </div></div></div>`;if(t==="searxng")return`<div class="set-row"><div class="set-info"><div class="set-title">SearXNG URL</div>
          <div class="set-desc">Base URL of the instance (its JSON API must be enabled).</div>
          <div class="gw-row ws-row">
            <input id="ws-url" class="gw-input" type="text" autocomplete="off" spellcheck="false"
                   placeholder="https://search.your-company.com" value="${c(a.searxng_url||"")}">
            ${a.searxng_url?'<button class="btn btn-outline btn-sm" id="ws-remove" data-what="searxng">Remove</button>':""}
          </div></div></div>`;if(t==="auto"){const s=[a.brave_key_set?["brave",`Brave Search API ${a.brave_key_masked}`]:null,a.tavily_key_set?["tavily",`Tavily ${a.tavily_key_masked}`]:null,a.searxng_url?["searxng",`SearXNG ${a.searxng_url}`]:null].filter(Boolean);return`<div class="set-row"><div class="set-info"><div class="set-title">Saved search keys</div>
          <div class="set-desc">${s.length?"Used in this order, then the free engines.":"None saved — pick Brave Search API, Tavily or SearXNG above to add one."}</div>
          ${s.map(([r,P])=>`<div class="gw-row ws-row"><code class="gw-code ws-saved">${c(P)}</code>
            <button class="btn btn-outline btn-sm ws-remove-one" data-what="${r}">Remove</button></div>`).join("")}
        </div></div>`}return""}function x(){return l?`<div class="gw-status gw-${l.tone}" style="margin-top:12px" data-ws-note>
        <svg class="ico ico-sm"><use href="#i-${l.tone==="ok"?"check":"alert"}"/></svg>
        <div><div class="gw-status-title">${c(l.title)}</div>
             ${l.sub?`<div class="gw-status-sub">${c(l.sub)}</div>`:""}</div></div>`:""}function v(){const t=y();if(!t||!a||!w())return;const e=i==="brave"||i==="tavily"||i==="searxng";t.innerHTML=`
      <h2>Web search</h2>
      <p class="conn-caption">How the agent searches the web for the web_research tool. Your organization's
        web-access rules still decide which pages it may open.</p>
      ${m()}
      <div class="set-row"><div class="set-info"><div class="set-title">Search provider</div>
          <div class="set-desc">${c(_[i]||"")}</div></div>
        <div class="set-ctl"><select id="ws-provider">
          ${g.map(([s,r])=>`<option value="${s}"${s===i?" selected":""}>${c(r)}</option>`).join("")}
        </select></div></div>
      ${S()}
      <div class="set-row"><div class="set-info"><div class="set-title">Test search</div>
          <div class="set-desc">${e?"Runs one real 1-result search with this provider (the key in the box, or the saved one).":"Pick Brave Search API, Tavily or SearXNG to test a key."}</div></div>
        <div class="set-ctl">
          <button class="btn btn-outline btn-sm" id="ws-test" ${e?"":"disabled"}>Test</button>
          <button class="btn btn-primary btn-sm" id="ws-save">Save</button>
        </div></div>
      ${x()}
      ${a.keys_encrypted_at_rest===!1?`<div class="gw-note">This computer's key store isn't available right now, so a saved key can't be encrypted yet.</div>`:""}`,n("#ws-provider")?.addEventListener("change",s=>{i=s.target.value,l=null,v()}),n("#ws-test")?.addEventListener("click",T),n("#ws-save")?.addEventListener("click",h),n("#ws-remove")?.addEventListener("click",s=>p(s.currentTarget.dataset.what)),t.querySelectorAll(".ws-remove-one").forEach(s=>s.addEventListener("click",()=>p(s.dataset.what))),n("#ws-key")?.addEventListener("keydown",s=>{s.key==="Enter"&&h()})}function f(t,e,s){const r=n(t);r&&(r.disabled=e,e?(r.dataset.prev=r.textContent,r.textContent=s):r.dataset.prev&&(r.textContent=r.dataset.prev))}async function T(){if(d)return;d=!0,f("#ws-test",!0,"Testing…");const t={provider:i},e=n("#ws-key")?.value.trim();e&&(t.api_key=e),i==="searxng"&&(t.searxng_url=n("#ws-url")?.value.trim()||"");try{const r=await u("test",t);l=r?.ok?{tone:"ok",title:"Search works",sub:`Got a result in ${r.took_ms??"?"} ms.`}:{tone:"err",title:"Test failed",sub:r?.error||"Unknown error"}}catch(r){l={tone:"err",title:"Test failed",sub:r.message||""}}d=!1;const s=n("#ws-key")?.value||"";v(),s&&n("#ws-key")&&(n("#ws-key").value=s)}async function h(){if(d)return;const t={provider:i},e=n("#ws-key")?.value.trim();e&&i==="brave"&&(t.brave_api_key=e),e&&i==="tavily"&&(t.tavily_api_key=e),i==="searxng"&&(t.searxng_url=n("#ws-url")?.value.trim()||""),d=!0,f("#ws-save",!0,"Saving…");try{const s=await u("save",t);s?.status&&(a=s.status),l=s?.ok?{tone:"ok",title:"Saved",sub:e?"The key is stored encrypted on this computer.":""}:{tone:"err",title:"Not saved",sub:s?.error||"Unknown error"}}catch(s){l={tone:"err",title:"Not saved",sub:s.message||""}}d=!1,v()}async function p(t){if(!(d||!t)){d=!0;try{const e=await u("remove",{what:t});e?.status&&(a=e.status),l=e?.ok?{tone:"ok",title:"Removed",sub:""}:{tone:"err",title:"Not removed",sub:e?.error||""}}catch(e){l={tone:"err",title:"Not removed",sub:e.message||""}}d=!1,v()}}window.addEventListener("kryex:settings-section-shown",t=>{t.detail?.section==="websearch"&&(l=null,i=null,k())}),window.__kryexReloadWebSearch=k})();
