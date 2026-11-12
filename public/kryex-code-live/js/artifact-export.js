(function(){"use strict";const T=new Set(["SCRIPT","STYLE","NOSCRIPT","TEMPLATE","HEAD","BUTTON","INPUT","SELECT","TEXTAREA","OPTION","IFRAME","OBJECT","EMBED"]),m=new Set(["P","DIV","SECTION","ARTICLE","MAIN","HEADER","FOOTER","ASIDE","NAV","FIGURE","FIGCAPTION","DETAILS","SUMMARY","FORM","FIELDSET","ADDRESS","DL","DT","DD"]),E=/^(H[1-6]|UL|OL|TABLE|PRE|HR|BLOCKQUOTE|SVG|CANVAS)$/,a=t=>t.tagName.toUpperCase(),f=t=>t.replace(/\s+/g," ").replace(/([\\`*_[\]])/g,"\\$1"),S=t=>t.replace(/\|/g,"\\|").replace(/\n+/g," ").trim(),A=t=>T.has(a(t))||t.hasAttribute("hidden")||t.getAttribute("aria-hidden")==="true",h=t=>t.nodeType===1&&(m.has(a(t))||E.test(a(t)));function u(t){if(t.nodeType===3)return f(t.textContent||"");if(t.nodeType!==1||A(t))return"";const e=t,r=()=>Array.from(e.childNodes).map(u).join("");switch(a(e)){case"BR":return`  
`;case"STRONG":case"B":{const n=r().trim();return n?`**${n}**`:""}case"EM":case"I":{const n=r().trim();return n?`*${n}*`:""}case"S":case"DEL":{const n=r().trim();return n?`~~${n}~~`:""}case"CODE":{const n=e.textContent||"";return n?"`"+n.replace(/`/g,"ˋ")+"`":""}case"A":{const n=r().trim(),i=e.getAttribute("href")||"";return/^(https?:|mailto:)/i.test(i)?`[${n||i}](${i.replace(/\)/g,"%29")})`:n}case"IMG":{const n=(e.getAttribute("alt")||"").trim(),i=e.getAttribute("src")||"";return/^https?:/i.test(i)?`![${f(n)}](${i})`:n?`*[image: ${f(n)}]*`:""}case"SVG":case"CANVAS":{const n=e.getAttribute("aria-label")||e.getAttribute("title")||"";return n?`*[chart: ${f(n)}]*`:"*[chart]*"}default:return r()}}function $(t){const e=Array.from(t.querySelectorAll("tr")).map(s=>Array.from(s.children).filter(o=>a(o)==="TH"||a(o)==="TD").map(o=>S(u(o))));if(!e.length)return"";const r=Math.max(...e.map(s=>s.length)),n=s=>[...s,...Array(r-s.length).fill("")],[i,...c]=e;return[`| ${n(i).join(" | ")} |`,`| ${Array(r).fill("---").join(" | ")} |`,...c.map(s=>`| ${n(s).join(" | ")} |`)].join(`
`)}function p(t,e){const r=a(t)==="OL";let n=Number(t.getAttribute("start")||1);return Array.from(t.children).filter(i=>a(i)==="LI").map(i=>{const c=r?`${n++}. `:"- ",s=[],o=[];i.childNodes.forEach(l=>{l.nodeType===1&&(a(l)==="UL"||a(l)==="OL")?o.push(p(l,e+1)):l.nodeType===1&&m.has(a(l))?s.push(d(l).trim()):s.push(u(l))});const O=s.join(" ").replace(/\s*\n\s*/g," ").trim();return"  ".repeat(e)+c+O+(o.length?`
`+o.join(`
`):"")}).join(`
`)}function d(t){if(t.nodeType===3)return f(t.textContent||"");if(t.nodeType!==1||A(t))return"";const e=t,r=a(e),n=/^H([1-6])$/.exec(r);if(n){const i=u(e).trim();return i?`

${"#".repeat(Number(n[1]))} ${i}

`:""}if(r==="UL"||r==="OL")return`

${p(e,0)}

`;if(r==="TABLE")return`

${$(e)}

`;if(r==="PRE")return`

\`\`\`
${(e.textContent||"").replace(/\n$/,"")}
\`\`\`

`;if(r==="HR")return`

---

`;if(r==="BLOCKQUOTE"){const i=Array.from(e.childNodes).map(d).join("").trim();return i?`

`+i.split(`
`).map(c=>`> ${c}`.trimEnd()).join(`
`)+`

`:""}if(r==="SVG"||r==="CANVAS"||r==="IMG")return`

${u(e)}

`;if(m.has(r)||r==="BODY"){if(!Array.from(e.children).some(h)){const o=u(e).trim();return o?`

${o}

`:""}let i="",c="";const s=()=>{const o=c.trim();o&&(i+=`

${o}

`),c=""};return e.childNodes.forEach(o=>{h(o)?(s(),i+=d(o)):c+=u(o)}),s(),i}return u(e)}function g(t,e){const r=new DOMParser().parseFromString(String(t||""),"text/html");let n=d(r.body).replace(/[ \t]+\n/g,c=>c.endsWith(`  
`)?c:`
`).replace(/\n{3,}/g,`

`).trim();const i=r.body.querySelector("h1")?.textContent?.trim();return e&&i!==String(e).trim()&&(n=`# ${f(String(e))}

${n}`),n+`
`}window.__kxArtifactExport={htmlToMarkdown:g}})();
