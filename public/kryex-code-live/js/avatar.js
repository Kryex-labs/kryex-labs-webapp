(()=>{const s=(e,t=document)=>t.querySelector(e),w=()=>s("#settings-content"),h=()=>window.__kryexCurrentSettingsSection?.()==="avatar";function o({id:e,title:t,desc:a,on:n}){return`<div class="set-row">
      <div class="set-info">
        <div class="set-title">${t}</div>
        <div class="set-desc">${a}</div>
      </div>
      <div class="set-ctl">
        <span class="switch" role="switch" aria-checked="${n?"true":"false"}" tabindex="0" id="${e}"></span>
      </div>
    </div>`}function d(e,t,a,n){const i=s(`#${e}`);if(!i)return;const l=()=>i.setAttribute("aria-checked",t()?"true":"false"),v=r=>{r.stopPropagation(),a(!t()),l(),n?.()};i.addEventListener("click",v),i.addEventListener("keydown",r=>{(r.key===" "||r.key==="Enter")&&(r.preventDefault(),v(r))}),l()}function b(){return window.__kryexAvatarLiveEnabled?.()??!0?window.__kryexAvatarStyle?.()==="ambient"?"ambient":"character":"off"}function u(e){return e==="off"?"Turn Character or Ambient back on to preview it.":e==="ambient"?"Click it — the same tour, shown as the dot-field.":"Click it — a quick tour through what it looks like at work."}function c(){if(!h())return;const e=w();if(!e)return;const t=b(),a=t==="off";e.innerHTML=`
      <h2>Avatar</h2>
      <div class="use-card" style="display:flex;flex-direction:column;justify-content:center;align-items:center;padding:32px 0;gap:10px">
        <div id="avatar-preview" style="width:140px;height:140px${a?";display:flex;align-items:center;justify-content:center;color:var(--text-4);font-size:12px;text-align:center":""}">${a?"Avatar disabled":""}</div>
        <div class="use-caption" id="avatar-preview-caption">${u(t)}</div>
      </div>
      <h3 class="set-subhead">Behavior</h3>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title">Avatar style</div>
          <div class="set-desc">Character is the animated mascot. Ambient swaps it for a state-reactive dot field — same real-time signal, no character, built for governance-facing contexts where a mascot reads as off-register. Off is a full kill switch — nothing mounts, nothing renders, no ongoing cost at all.</div>
        </div>
        <div class="set-ctl">
          <div class="seg3" id="av-style-seg" role="radiogroup">
            <button class="seg3-btn${t==="character"?" active":""}" data-style-choice="character">Character</button>
            <button class="seg3-btn${t==="ambient"?" active":""}" data-style-choice="ambient">Ambient</button>
            <button class="seg3-btn${t==="off"?" active":""}" data-style-choice="off">Off</button>
          </div>
        </div>
      </div>
      ${o({id:"av-dashboard-switch",title:"Dashboard companion",desc:"The hanging character near the window controls while the New Session dashboard is showing. Purely decorative — no functional signal.",on:window.__kryexAvatarDashboardEnabled?.()??!0})}
      ${o({id:"av-live-switch",title:"Live agent avatar",desc:"The reactive indicator on the most recent turn — character or ambient, per the style above — that reflects what the agent is actually doing: thinking, running a tool, waiting on approval.",on:window.__kryexAvatarLiveEnabled?.()??!0})}
      ${o({id:"av-bubbles-switch",title:"Speech bubbles",desc:"Hover greetings and the short aside shown when a turn finishes. Only visible when the dashboard or live avatar above is also on.",on:window.__kryexAvatarBubblesEnabled?.()??!0})}`,d("av-dashboard-switch",window.__kryexAvatarDashboardEnabled,window.__kryexSetAvatarDashboardEnabled),d("av-live-switch",window.__kryexAvatarLiveEnabled,window.__kryexSetAvatarLiveEnabled,c),d("av-bubbles-switch",window.__kryexAvatarBubblesEnabled,window.__kryexSetAvatarBubblesEnabled),s("#av-style-seg")?.querySelectorAll(".seg3-btn").forEach(n=>{n.addEventListener("click",()=>{const i=n.dataset.styleChoice;i==="off"?(window.__kryexSetAvatarLiveEnabled?.(!1),window.__kryexSetAvatarDashboardEnabled?.(!1),window.__kryexSetAvatarBubblesEnabled?.(!1)):(window.__kryexSetAvatarStyle?.(i),window.__kryexSetAvatarLiveEnabled?.(!0),window.__kryexSetAvatarDashboardEnabled?.(!0),window.__kryexSetAvatarBubblesEnabled?.(!0)),c()})}),a?window.__kryexCompanion?.unmountPreview():window.__kryexCompanion?.mountPreview(s("#avatar-preview"))}window.addEventListener("kryex:settings-section-shown",e=>{if(e.detail?.section!=="avatar"){window.__kryexCompanion?.unmountPreview();return}c()})})();
