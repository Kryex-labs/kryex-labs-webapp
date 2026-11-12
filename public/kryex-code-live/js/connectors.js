/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Settings › Connectors (personal connectors).

   Services each person connects with their OWN account (GitHub first).
   Kryex Cloud keeps the sign-in (encrypted, survives sign-out/sign-in and
   new machines) and runs every tool call as that person; the org decides
   which connectors/tools are allowed. Catalog and status come from Kryex
   Cloud via the local backend (/connectors/*  ->  kryex_connectors.py).

   Views:  list (Discover / Yours, search)  ->  detail (tools, metadata,
   Connect / Reconnect / Disconnect).  Connect opens the provider's sign-in
   in the system browser and polls status until it lands.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const content = () => $('#settings-content');
  const sectionOpen = () => window.__kryexCurrentSettingsSection?.() === 'connectors';

  const POLL_MS = 2000, POLL_MAX_MS = 10 * 60 * 1000;
  let data = null;                 // {ok, signed_in, connectors, stale?, error?}
  let loadErr = '';
  let view = { mode: 'list', tab: 'discover', q: '' };
  let waiting = null;              // {slug, started, timer, slow}
  const failure = {};              // slug -> {error, kind?}: why the last connect / sign-in didn't finish
  // A published connector the server reports `available: false` is one whose
  // Kryex-side setup (Kryex's own OAuth app for that service) is missing or
  // broken -- a server problem Kryex fixes, not "coming soon". Said plainly,
  // and the list reloads by itself when the manifest push says it changed.
  const UNAVAILABLE_TITLE = 'Temporarily unavailable';
  const UNAVAILABLE_TEXT = "Kryex is fixing this connector's setup — try again later.";
  const VERSION_POLL_MS = 4000;
  let versionTimer = null;
  let lastVersion = null;
  const SLOW_MS = 90 * 1000;       // after this, explain what usually blocks a sign-in
  let confirmDisconnect = null;    // slug awaiting 2nd click
  let busy = {};                   // slug -> true while an action is in flight

  // Simulated catalog for the browser-only prototype (no Electron host).
  const SIM = {
    ok: true, signed_in: true, connectors: [{
      slug: 'github', name: 'GitHub', tagline: 'Work with repositories, issues and pull requests',
      description: 'Connect GitHub so Kryex Code can read code, search issues, open pull requests and manage branches — as you, with your own GitHub permissions.',
      provider: 'github', endpoint: 'https://api.githubcopilot.com/mcp/', category: 'Developer tools', made_by: 'GitHub',
      made_by_url: 'https://github.com', docs_url: 'https://docs.github.com', support_url: '', privacy_url: '',
      sign_in: 'required', added_at: '2026-10-12T00:00:00Z', available: true, org_enabled: true,
      tools: ['get_me', 'search_code', 'create_pull_request', 'merge_pull_request', 'delete_file'].map((n, i) => ({ name: n, description: '', op_class: ['read', 'read', 'write', 'write', 'admin'][i], blocked: n === 'delete_file' })),
      connection: { status: 'not_connected' },
    }, {
      slug: 'org-6f1c2a904b9b9539', org: true, mode: 'oauth', name: 'lakehouse', type_label: 'Databricks', account_kind: 'account',
      tagline: 'Sales lakehouse (prod workspace)', description: "Your organization's Databricks connection. It runs as you.",
      provider: 'databricks', endpoint: 'dbc-1a2b3c4d-5e6f.cloud.databricks.com', category: 'From your organization', made_by: 'Your organization',
      available: true, org_enabled: true, tools: [{ name: 'query', description: '', op_class: 'read', blocked: false }],
      connection: { status: 'not_connected' },
    }],
  };

  // ── data ───────────────────────────────────────────────────────────────
  async function rpc(path, body) {
    if (!HAS_HOST) {
      await new Promise((r) => setTimeout(r, 250));
      if (path === '/connectors/list') return structuredClone(SIM);
      return { ok: false, error: 'Not available in the browser prototype' };
    }
    const r = await window.__rpc('POST', path, body || {});
    return r?.body || { ok: false, error: `HTTP ${r?.status}` };
  }

  async function load(silent) {
    try {
      const d = await rpc('/connectors/list');
      data = d; loadErr = '';
      if (typeof d?.version === 'number') lastVersion = d.version;
    } catch (e) {
      if (!data) loadErr = String(e?.message || e);
    }
    if (!silent || sectionOpen()) render();
  }

  const all = () => (data?.connectors || []);
  const bySlug = (slug) => all().find((c) => c.slug === slug);
  const state = (c) => {
    if (!c.org_enabled) return 'disabled';
    if (!c.available) return 'unavailable';
    const s = c.connection?.status;
    if (s === 'connected') return 'connected';
    if (s === 'reauth_required') return 'reauth';
    if (s === 'needs_install') return 'install';
    return 'none';
  };

  // ── logos ──────────────────────────────────────────────────────────────
  // Org data sources (From your organization): real vendor marks, by connection type.
  const LOGOS = {
    postgres: { color: '#4169E1', path: 'M23.5594 14.7228a.5269.5269 0 0 0-.0563-.1191c-.139-.2632-.4768-.3418-1.0074-.2321-1.6533.3411-2.2935.1312-2.5256-.0191 1.342-2.0482 2.445-4.522 3.0411-6.8297.2714-1.0507.7982-3.5237.1222-4.7316a1.5641 1.5641 0 0 0-.1509-.235C21.6931.9086 19.8007.0248 17.5099.0005c-1.4947-.0158-2.7705.3461-3.1161.4794a9.449 9.449 0 0 0-.5159-.0816 8.044 8.044 0 0 0-1.3114-.1278c-1.1822-.0184-2.2038.2642-3.0498.8406-.8573-.3211-4.7888-1.645-7.2219.0788C.9359 2.1526.3086 3.8733.4302 6.3043c.0409.818.5069 3.334 1.2423 5.7436.4598 1.5065.9387 2.7019 1.4334 3.582.553.9942 1.1259 1.5933 1.7143 1.7895.4474.1491 1.1327.1441 1.8581-.7279.8012-.9635 1.5903-1.8258 1.9446-2.2069.4351.2355.9064.3625 1.39.3772a.0569.0569 0 0 0 .0004.0041 11.0312 11.0312 0 0 0-.2472.3054c-.3389.4302-.4094.5197-1.5002.7443-.3102.064-1.1344.2339-1.1464.8115-.0025.1224.0329.2309.0919.3268.2269.4231.9216.6097 1.015.6331 1.3345.3335 2.5044.092 3.3714-.6787-.017 2.231.0775 4.4174.3454 5.0874.2212.5529.7618 1.9045 2.4692 1.9043.2505 0 .5263-.0291.8296-.0941 1.7819-.3821 2.5557-1.1696 2.855-2.9059.1503-.8707.4016-2.8753.5388-4.1012.0169-.0703.0357-.1207.057-.1362.0007-.0005.0697-.0471.4272.0307a.3673.3673 0 0 0 .0443.0068l.2539.0223.0149.001c.8468.0384 1.9114-.1426 2.5312-.4308.6438-.2988 1.8057-1.0323 1.5951-1.6698zM2.371 11.8765c-.7435-2.4358-1.1779-4.8851-1.2123-5.5719-.1086-2.1714.4171-3.6829 1.5623-4.4927 1.8367-1.2986 4.8398-.5408 6.108-.13-.0032.0032-.0066.0061-.0098.0094-2.0238 2.044-1.9758 5.536-1.9708 5.7495-.0002.0823.0066.1989.0162.3593.0348.5873.0996 1.6804-.0735 2.9184-.1609 1.1504.1937 2.2764.9728 3.0892.0806.0841.1648.1631.2518.2374-.3468.3714-1.1004 1.1926-1.9025 2.1576-.5677.6825-.9597.5517-1.0886.5087-.3919-.1307-.813-.5871-1.2381-1.3223-.4796-.839-.9635-2.0317-1.4155-3.5126zm6.0072 5.0871c-.1711-.0428-.3271-.1132-.4322-.1772.0889-.0394.2374-.0902.4833-.1409 1.2833-.2641 1.4815-.4506 1.9143-1.0002.0992-.126.2116-.2687.3673-.4426a.3549.3549 0 0 0 .0737-.1298c.1708-.1513.2724-.1099.4369-.0417.156.0646.3078.26.3695.4752.0291.1016.0619.2945-.0452.4444-.9043 1.2658-2.2216 1.2494-3.1676 1.0128zm2.094-3.988-.0525.141c-.133.3566-.2567.6881-.3334 1.003-.6674-.0021-1.3168-.2872-1.8105-.8024-.6279-.6551-.9131-1.5664-.7825-2.5004.1828-1.3079.1153-2.4468.079-3.0586-.005-.0857-.0095-.1607-.0122-.2199.2957-.2621 1.6659-.9962 2.6429-.7724.4459.1022.7176.4057.8305.928.5846 2.7038.0774 3.8307-.3302 4.7363-.084.1866-.1633.3629-.2311.5454zm7.3637 4.5725c-.0169.1768-.0358.376-.0618.5959l-.146.4383a.3547.3547 0 0 0-.0182.1077c-.0059.4747-.054.6489-.115.8693-.0634.2292-.1353.4891-.1794 1.0575-.11 1.4143-.8782 2.2267-2.4172 2.5565-1.5155.3251-1.7843-.4968-2.0212-1.2217a6.5824 6.5824 0 0 0-.0769-.2266c-.2154-.5858-.1911-1.4119-.1574-2.5551.0165-.5612-.0249-1.9013-.3302-2.6462.0044-.2932.0106-.5909.019-.8918a.3529.3529 0 0 0-.0153-.1126 1.4927 1.4927 0 0 0-.0439-.208c-.1226-.4283-.4213-.7866-.7797-.9351-.1424-.059-.4038-.1672-.7178-.0869.067-.276.1831-.5875.309-.9249l.0529-.142c.0595-.16.134-.3257.213-.5012.4265-.9476 1.0106-2.2453.3766-5.1772-.2374-1.0981-1.0304-1.6343-2.2324-1.5098-.7207.0746-1.3799.3654-1.7088.5321a5.6716 5.6716 0 0 0-.1958.1041c.0918-1.1064.4386-3.1741 1.7357-4.4823a4.0306 4.0306 0 0 1 .3033-.276.3532.3532 0 0 0 .1447-.0644c.7524-.5706 1.6945-.8506 2.802-.8325.4091.0067.8017.0339 1.1742.081 1.939.3544 3.2439 1.4468 4.0359 2.3827.8143.9623 1.2552 1.9315 1.4312 2.4543-1.3232-.1346-2.2234.1268-2.6797.779-.9926 1.4189.543 4.1729 1.2811 5.4964.1353.2426.2522.4522.2889.5413.2403.5825.5515.9713.7787 1.2552.0696.087.1372.1714.1885.245-.4008.1155-1.1208.3825-1.0552 1.717-.0123.1563-.0423.4469-.0834.8148-.0461.2077-.0702.4603-.0994.7662zm.8905-1.6211c-.0405-.8316.2691-.9185.5967-1.0105a2.8566 2.8566 0 0 0 .135-.0406 1.202 1.202 0 0 0 .1342.103c.5703.3765 1.5823.4213 3.0068.1344-.2016.1769-.5189.3994-.9533.6011-.4098.1903-1.0957.333-1.7473.3636-.7197.0336-1.0859-.0807-1.1721-.151zm.5695-9.2712c-.0059.3508-.0542.6692-.1054 1.0017-.055.3576-.112.7274-.1264 1.1762-.0142.4368.0404.8909.0932 1.3301.1066.887.216 1.8003-.2075 2.7014a3.5272 3.5272 0 0 1-.1876-.3856c-.0527-.1276-.1669-.3326-.3251-.6162-.6156-1.1041-2.0574-3.6896-1.3193-4.7446.3795-.5427 1.3408-.5661 2.1781-.463zm.2284 7.0137a12.3762 12.3762 0 0 0-.0853-.1074l-.0355-.0444c.7262-1.1995.5842-2.3862.4578-3.4385-.0519-.4318-.1009-.8396-.0885-1.2226.0129-.4061.0666-.7543.1185-1.0911.0639-.415.1288-.8443.1109-1.3505.0134-.0531.0188-.1158.0118-.1902-.0457-.4855-.5999-1.938-1.7294-3.253-.6076-.7073-1.4896-1.4972-2.6889-2.0395.5251-.1066 1.2328-.2035 2.0244-.1859 2.0515.0456 3.6746.8135 4.8242 2.2824a.908.908 0 0 1 .0667.1002c.7231 1.3556-.2762 6.2751-2.9867 10.5405zm-8.8166-6.1162c-.025.1794-.3089.4225-.6211.4225a.5821.5821 0 0 1-.0809-.0056c-.1873-.026-.3765-.144-.5059-.3156-.0458-.0605-.1203-.178-.1055-.2844.0055-.0401.0261-.0985.0925-.1488.1182-.0894.3518-.1226.6096-.0867.3163.0441.6426.1938.6113.4186zm7.9305-.4114c.0111.0792-.049.201-.1531.3102-.0683.0717-.212.1961-.4079.2232a.5456.5456 0 0 1-.075.0052c-.2935 0-.5414-.2344-.5607-.3717-.024-.1765.2641-.3106.5611-.352.297-.0414.6111.0088.6356.1851z' },
    supabase: { color: '#3FCF8E', path: 'M11.9 1.036c-.015-.986-1.26-1.41-1.874-.637L.764 12.05C-.33 13.427.65 15.455 2.409 15.455h9.579l.113 7.51c.014.985 1.259 1.408 1.873.636l9.262-11.653c1.093-1.375.113-3.403-1.645-3.403h-9.642z' },
    mysql: { color: '#4479A1', path: 'M16.405 5.501c-.115 0-.193.014-.274.033v.013h.014c.054.104.146.18.214.273.054.107.1.214.154.32l.014-.015c.094-.066.14-.172.14-.333-.04-.047-.046-.094-.08-.14-.04-.067-.126-.1-.18-.153zM5.77 18.695h-.927a50.854 50.854 0 00-.27-4.41h-.008l-1.41 4.41H2.45l-1.4-4.41h-.01a72.892 72.892 0 00-.195 4.41H0c.055-1.966.192-3.81.41-5.53h1.15l1.335 4.064h.008l1.347-4.064h1.095c.242 2.015.384 3.86.428 5.53zm4.017-4.08c-.378 2.045-.876 3.533-1.492 4.46-.482.716-1.01 1.073-1.583 1.073-.153 0-.34-.046-.566-.138v-.494c.11.017.24.026.386.026.268 0 .483-.075.647-.222.197-.18.295-.382.295-.605 0-.155-.077-.47-.23-.944L6.23 14.615h.91l.727 2.36c.164.536.233.91.205 1.123.4-1.064.678-2.227.835-3.483zm12.325 4.08h-2.63v-5.53h.885v4.85h1.745zm-3.32.135l-1.016-.5c.09-.076.177-.158.255-.25.433-.506.648-1.258.648-2.253 0-1.83-.718-2.746-2.155-2.746-.704 0-1.254.232-1.65.697-.43.508-.646 1.256-.646 2.245 0 .972.19 1.686.574 2.14.35.41.877.615 1.583.615.264 0 .506-.033.725-.098l1.325.772.36-.622zM15.5 17.588c-.225-.36-.337-.94-.337-1.736 0-1.393.424-2.09 1.27-2.09.443 0 .77.167.977.5.224.362.336.936.336 1.723 0 1.404-.424 2.108-1.27 2.108-.445 0-.77-.167-.978-.5zm-1.658-.425c0 .47-.172.856-.516 1.156-.344.3-.803.45-1.384.45-.543 0-1.064-.172-1.573-.515l.237-.476c.438.22.833.328 1.19.328.332 0 .593-.073.783-.22a.754.754 0 00.3-.615c0-.33-.23-.61-.648-.845-.388-.213-1.163-.657-1.163-.657-.422-.307-.632-.636-.632-1.177 0-.45.157-.81.47-1.085.315-.278.72-.415 1.22-.415.512 0 .98.136 1.4.41l-.213.476a2.726 2.726 0 00-1.064-.23c-.283 0-.502.068-.654.206a.685.685 0 00-.248.524c0 .328.234.61.666.85.393.215 1.187.67 1.187.67.433.305.648.63.648 1.168zm9.382-5.852c-.535-.014-.95.04-1.297.188-.1.04-.26.04-.274.167.055.053.063.14.11.214.08.134.218.313.346.407.14.11.28.216.427.31.26.16.555.255.81.416.145.094.293.213.44.313.073.05.12.14.214.172v-.02c-.046-.06-.06-.147-.105-.214-.067-.067-.134-.127-.2-.193a3.223 3.223 0 00-.695-.675c-.214-.146-.682-.35-.77-.595l-.013-.014c.146-.013.32-.066.46-.106.227-.06.435-.047.67-.106.106-.027.213-.06.32-.094v-.06c-.12-.12-.21-.283-.334-.395a8.867 8.867 0 00-1.104-.823c-.21-.134-.476-.22-.697-.334-.08-.04-.214-.06-.26-.127-.12-.146-.19-.34-.275-.514a17.69 17.69 0 01-.547-1.163c-.12-.262-.193-.523-.34-.763-.69-1.137-1.437-1.826-2.586-2.5-.247-.14-.543-.2-.856-.274-.167-.008-.334-.02-.5-.027-.11-.047-.216-.174-.31-.235-.38-.24-1.364-.76-1.644-.072-.18.434.267.862.422 1.082.115.153.26.328.34.5.047.116.06.235.107.356.106.294.207.622.347.897.073.14.153.287.247.413.054.073.146.107.167.227-.094.136-.1.334-.154.5-.24.757-.146 1.693.194 2.25.107.166.362.534.703.393.3-.12.234-.5.32-.835.02-.08.007-.133.048-.187v.015c.094.188.188.367.274.555.206.328.566.668.867.895.16.12.287.328.487.402v-.02h-.015c-.043-.058-.1-.086-.154-.133a3.445 3.445 0 01-.35-.4 8.76 8.76 0 01-.747-1.218c-.11-.21-.202-.436-.29-.643-.04-.08-.04-.2-.107-.24-.1.146-.247.273-.32.453-.127.288-.14.642-.188 1.01-.027.007-.014 0-.027.014-.214-.052-.287-.274-.367-.46-.2-.475-.233-1.238-.06-1.785.047-.14.247-.582.167-.716-.042-.127-.174-.2-.247-.303a2.478 2.478 0 01-.24-.427c-.16-.374-.24-.788-.414-1.162-.08-.173-.22-.354-.334-.513-.127-.18-.267-.307-.368-.52-.033-.073-.08-.194-.027-.274.014-.054.042-.075.094-.09.088-.072.335.022.422.062.247.1.455.194.662.334.094.066.195.193.315.226h.14c.214.047.455.014.655.073.355.114.675.28.962.46a5.953 5.953 0 012.085 2.286c.08.154.115.295.188.455.14.33.313.663.455.982.14.315.275.636.476.897.1.14.502.213.682.286.133.06.34.115.46.188.23.14.454.3.67.454.11.076.443.243.463.378z' },
    mariadb: { color: '#003545', path: 'M23.157 4.412c-.676.284-.79.31-1.673.372-.65.045-.757.057-1.212.209-.75.246-1.395.75-2.02 1.59-.296.398-1.249 1.913-1.249 1.988 0 .057-.65.998-.915 1.32-.574.713-1.08 1.079-2.14 1.59-.77.36-1.224.524-4.102 1.477-1.073.353-2.133.738-2.367.864-.852.449-1.515 1.036-2.203 1.938-1.003 1.32-.972 1.313-3.042.947a12.264 12.264 0 00-.675-.063c-.644-.05-1.023.044-1.332.334L0 17.193l.177.088c.094.05.353.234.561.398.215.17.461.347.55.391.088.044.17.088.183.101.012.013-.089.17-.228.353-.435.581-.593.871-.574 1.048.019.164.032.17.43.17.517-.006.826-.056 1.261-.208.65-.233 2.058-.94 2.784-1.4.776-.5 1.717-.998 1.956-1.042.082-.02.354-.07.594-.114.58-.107 1.464-.095 2.587.05.108.013.373.045.6.064.227.025.43.057.454.076.026.012.474.037.998.056.934.026 1.104.007 1.3-.189.126-.133.385-.631.498-.985.209-.643.417-.921.366-.492-.113.966-.322 1.692-.713 2.411-.259.499-.663 1.092-.934 1.395-.322.347-.315.36.088.315.619-.063 1.471-.397 2.096-.82.827-.562 1.647-1.691 2.19-3.03.107-.27.22-.22.183.083-.013.094-.038.315-.057.498l-.031.328.353-.202c.833-.48 1.414-1.262 2.127-2.884.227-.518.877-2.922 1.073-3.976a9.64 9.64 0 01.271-1.042c.127-.429.196-.555.48-.858.183-.19.625-.555.978-.808.72-.505.953-.75 1.187-1.205.208-.417.284-1.13.132-1.357-.132-.202-.284-.196-.763.006Z' },
    cockroachdb: { color: '#6933FF', path: 'M17.645 16.155a13.013 13.013 0 0 0-4.479-13.287 11.617 11.617 0 0 1 5.815-1.546c.774 0 1.545.075 2.304.226l.32-1.282A13.092 13.092 0 0 0 18.98 0 12.93 12.93 0 0 0 12 2.03 12.933 12.933 0 0 0 5.021 0C4.139 0 3.26.089 2.396.266l.319 1.282a11.83 11.83 0 0 1 2.306-.226 11.64 11.64 0 0 1 5.817 1.544 13.01 13.01 0 0 0 .792 20.877l.375.257.373-.257c2.624-1.801 4.5-4.5 5.27-7.588zm-6.305 5.7A11.687 11.687 0 0 1 7.825 9.519a13.08 13.08 0 0 0 2.457 2.977 3.202 3.202 0 0 1 1.058 2.383zm.661-9.657a11.717 11.717 0 0 1-2.343-2.315 3.23 3.23 0 0 1 0-3.912 11.67 11.67 0 0 1 2.347-2.333c.9.671 1.697 1.468 2.37 2.366a3.197 3.197 0 0 1 0 3.832 11.816 11.816 0 0 1-2.374 2.362zm.659 9.657v-6.976a3.202 3.202 0 0 1 1.06-2.383 13.026 13.026 0 0 0 2.455-2.977 11.694 11.694 0 0 1-3.515 12.336Z' },
    databricks: { color: '#FF3621', path: 'M.95 14.184L12 20.403l9.919-5.55v2.21L12 22.662l-10.484-5.96-.565.308v.77L12 24l11.05-6.218v-4.317l-.515-.309L12 19.118l-9.867-5.653v-2.21L12 16.805l11.05-6.218V6.32l-.515-.308L12 11.974 2.647 6.681 12 1.388l7.76 4.368.668-.411v-.566L12 0 .95 6.27v.72L12 13.207l9.919-5.55v2.26L12 15.52 1.516 9.56l-.565.308Z' },
    datadog: { color: '#632CA6', path: 'M19.57 17.04l-1.997-1.316-1.665 2.782-1.937-.567-1.706 2.604.087.82 9.274-1.71-.538-5.794zm-8.649-2.498l1.488-.204c.241.108.409.15.697.223.45.117.97.23 1.741-.16.18-.088.553-.43.704-.625l6.096-1.106.622 7.527-10.444 1.882zm11.325-2.712l-.602.115L20.488 0 .789 2.285l2.427 19.693 2.306-.334c-.184-.263-.471-.581-.96-.989-.68-.564-.44-1.522-.039-2.127.53-1.022 3.26-2.322 3.106-3.956-.056-.594-.15-1.368-.702-1.898-.02.22.017.432.017.432s-.227-.289-.34-.683c-.112-.15-.2-.199-.319-.4-.085.233-.073.503-.073.503s-.186-.437-.216-.807c-.11.166-.137.48-.137.48s-.241-.69-.186-1.062c-.11-.323-.436-.965-.343-2.424.6.421 1.924.321 2.44-.439.171-.251.288-.939-.086-2.293-.24-.868-.835-2.16-1.066-2.651l-.028.02c.122.395.374 1.223.47 1.625.293 1.218.372 1.642.234 2.204-.116.488-.397.808-1.107 1.165-.71.358-1.653-.514-1.713-.562-.69-.55-1.224-1.447-1.284-1.883-.062-.477.275-.763.445-1.153-.243.07-.514.192-.514.192s.323-.334.722-.624c.165-.109.262-.178.436-.323a9.762 9.762 0 0 0-.456.003s.42-.227.855-.392c-.318-.014-.623-.003-.623-.003s.937-.419 1.678-.727c.509-.208 1.006-.147 1.286.257.367.53.752.817 1.569.996.501-.223.653-.337 1.284-.509.554-.61.99-.688.99-.688s-.216.198-.274.51c.314-.249.66-.455.66-.455s-.134.164-.259.426l.03.043c.366-.22.797-.394.797-.394s-.123.156-.268.358c.277-.002.838.012 1.056.037 1.285.028 1.552-1.374 2.045-1.55.618-.22.894-.353 1.947.68.903.888 1.609 2.477 1.259 2.833-.294.295-.874-.115-1.516-.916a3.466 3.466 0 0 1-.716-1.562 1.533 1.533 0 0 0-.497-.85s.23.51.23.96c0 .246.03 1.165.424 1.68-.039.076-.057.374-.1.43-.458-.554-1.443-.95-1.604-1.067.544.445 1.793 1.468 2.273 2.449.453.927.186 1.777.416 1.997.065.063.976 1.197 1.15 1.767.306.994.019 2.038-.381 2.685l-1.117.174c-.163-.045-.273-.068-.42-.153.08-.143.241-.5.243-.572l-.063-.111c-.348.492-.93.97-1.414 1.245-.633.359-1.363.304-1.838.156-1.348-.415-2.623-1.327-2.93-1.566 0 0-.01.191.048.234.34.383 1.119 1.077 1.872 1.56l-1.605.177.759 5.908c-.337.048-.39.071-.757.124-.325-1.147-.946-1.895-1.624-2.332-.599-.384-1.424-.47-2.214-.314l-.05.059a2.851 2.851 0 0 1 1.863.444c.654.413 1.181 1.481 1.375 2.124.248.822.42 1.7-.248 2.632-.476.662-1.864 1.028-2.986.237.3.481.705.876 1.25.95.809.11 1.577-.03 2.106-.574.452-.464.69-1.434.628-2.456l.714-.104.258 1.834 11.827-1.424zM15.05 6.848c-.034.075-.085.125-.007.37l.004.014.013.032.032.073c.14.287.295.558.552.696.067-.011.136-.019.207-.023.242-.01.395.028.492.08.009-.048.01-.119.005-.222-.018-.364.072-.982-.626-1.308-.264-.122-.634-.084-.757.068a.302.302 0 0 1 .058.013c.186.066.06.13.027.207m1.958 3.392c-.092-.05-.52-.03-.821.005-.574.068-1.193.267-1.328.372-.247.191-.135.523.047.66.511.382.96.638 1.432.575.29-.038.546-.497.728-.914.124-.288.124-.598-.058-.698m-5.077-2.942c.162-.154-.805-.355-1.556.156-.554.378-.571 1.187-.041 1.646.053.046.096.078.137.104a4.77 4.77 0 0 1 1.396-.412c.113-.125.243-.345.21-.745-.044-.542-.455-.456-.146-.749' },
    github: { color: '#ffffff', light: '#181717', path: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12' },
  };
  function logo(c, size) {
    // Uploaded in the admin's Connector catalog (data: image URL, checked
    // server-side). Rendered only through <img>, so an SVG can't run script.
    if (typeof c.logo === 'string' && /^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(c.logo)) {
      return `<span class="cx-logo cx-logo-img" style="width:${size}px;height:${size}px">
        <img src="${esc(c.logo)}" alt="" draggable="false"></span>`;
    }
    const l = LOGOS[c.slug] || LOGOS[c.provider];
    if (l) {
      return `<span class="cx-logo" style="--cx-logo:${l.color};--cx-logo-light:${l.light || l.color};width:${size}px;height:${size}px">
        <svg viewBox="0 0 24 24" width="${Math.round(size * 0.5)}" height="${Math.round(size * 0.5)}" aria-hidden="true"><path fill="currentColor" d="${l.path}"/></svg></span>`;
    }
    return `<span class="cx-logo cx-logo-letter" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px" aria-hidden="true">${esc((c.name || '?').slice(0, 1))}</span>`;
  }
  const icon = (id, cls = 'ico ico-sm') => `<svg class="${cls}"><use href="#${id}"/></svg>`;

  // ── render ─────────────────────────────────────────────────────────────
  function render() {
    if (!sectionOpen()) return;
    const el = content();
    if (!el) return;
    if (!data && !loadErr) return renderLoading(el);
    if (!data && loadErr) return renderMessage(el, 'i-alert', "Couldn't load connectors", loadErr, 'Try again', () => { loadErr = ''; renderLoading(el); load(false); });
    if (data && data.signed_in === false) {
      return renderMessage(el, 'i-user', 'Sign in to use connectors',
        'Connectors use your Kryex account to keep your sign-ins safe on the server, so they follow you to any machine.',
        'Go to Account', () => window.__kryexOpenSettings?.('account'));
    }
    if (!data.ok && !all().length) {
      return renderMessage(el, 'i-alert', "Couldn't reach Kryex Cloud", data.error || 'Check your connection and try again.', 'Try again', () => { data = null; renderLoading(el); load(false); });
    }
    if (view.mode === 'detail' && bySlug(view.slug)) return renderDetail(el, bySlug(view.slug));
    view.mode = 'list';
    renderList(el);
  }

  function header(right = '') {
    return `<div class="cx-head"><h2>Connectors</h2>${right}</div>`;
  }

  function renderLoading(el) {
    el.innerHTML = `${header()}
      <div class="cx-sub">Connect your own accounts so Kryex Code can work with them as you.</div>
      <div class="cx-grid">${Array.from({ length: 4 }, () => `
        <div class="cx-card cx-skel-card" aria-hidden="true">
          <span class="cx-skel" style="width:40px;height:40px;border-radius:10px"></span>
          <div style="flex:1;display:flex;flex-direction:column;gap:7px">
            <span class="cx-skel" style="width:40%;height:12px"></span>
            <span class="cx-skel" style="width:85%;height:10px"></span>
            <span class="cx-skel" style="width:30%;height:10px"></span>
          </div></div>`).join('')}</div>`;
  }

  function renderMessage(el, ico, title, sub, action, onAction) {
    el.innerHTML = `${header()}
      <div class="conn-empty cx-message">
        ${icon(ico, 'conn-empty-ico')}
        <div class="conn-empty-title">${esc(title)}</div>
        <div class="conn-empty-sub">${esc(sub)}</div>
        ${action ? `<button class="btn btn-outline btn-sm" id="cx-msg-action" style="margin-top:10px">${esc(action)}</button>` : ''}
      </div>`;
    $('#cx-msg-action', el)?.addEventListener('click', onAction);
  }

  function actionChip(c) {
    const st = state(c);
    if (waiting?.slug === c.slug) return `<span class="cx-chip cx-chip-wait"><span class="kacc-spinner"></span>Waiting</span>`;
    if (st === 'connected') return `<span class="cx-chip cx-chip-ok">${icon('i-check')}Connected</span>`;
    if (st === 'reauth') return `<span class="cx-chip cx-chip-warn">Reconnect</span>`;
    if (st === 'install') return `<span class="cx-chip cx-chip-warn">Finish setup</span>`;
    if (st === 'disabled') return `<span class="cx-chip cx-chip-muted" title="Turned off by your organization">${icon('i-lock')}Off</span>`;
    if (st === 'unavailable') return `<span class="cx-chip cx-chip-muted" data-unavailable title="${esc(UNAVAILABLE_TEXT)}">${icon('i-alert')}Unavailable</span>`;
    return `<button class="cx-add" data-connect="${esc(c.slug)}" aria-label="Connect ${esc(c.name)}" title="Connect ${esc(c.name)}">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>`;
  }

  function renderList(el) {
    const q = view.q.trim().toLowerCase();
    // Yours = what you've connected; Discover = what you haven't yet. A
    // connector moves from Discover to Yours when you connect it (and back
    // when you disconnect) -- never listed in both.
    const isYours = (c) => ['connected', 'reauth', 'install'].includes(state(c));
    const yours = all().filter(isYours);
    let list = view.tab === 'yours' ? yours : all().filter((c) => !isYours(c));
    const discoverAllConnected = view.tab === 'discover' && !list.length && yours.length > 0;
    if (q) list = list.filter((c) => [c.name, c.tagline, c.description, c.category, c.made_by].some((v) => (v || '').toLowerCase().includes(q)));

    el.innerHTML = `${header(`
        <div class="cx-head-right">
          <div class="cx-seg" role="tablist" aria-label="Connector list">
            <button role="tab" aria-selected="${view.tab === 'yours'}" class="${view.tab === 'yours' ? 'on' : ''}" data-tab="yours">Yours${yours.length ? `<span class="cx-seg-n">${yours.length}</span>` : ''}</button>
            <button role="tab" aria-selected="${view.tab === 'discover'}" class="${view.tab === 'discover' ? 'on' : ''}" data-tab="discover">Discover</button>
          </div>
          <label class="cx-search">${icon('i-search')}<input id="cx-q" placeholder="Search" value="${esc(view.q)}" aria-label="Search connectors"></label>
        </div>`)}
      <div class="cx-sub">Connect your own accounts so Kryex Code can work with them as you. Your sign-in is stored securely in Kryex Cloud and follows you to any machine.${data.stale ? ' <span class="cx-stale">Showing last known list — reconnecting…</span>' : ''}</div>
      ${list.length ? [['From your organization', list.filter((c) => c.org)],
                       [view.tab === 'yours' ? 'Connected' : 'Available to connect', list.filter((c) => !c.org)]]
        .filter(([, items]) => items.length).map(([label, items]) => `
      <div class="cx-section-label">${label}<span class="cx-count">${items.length}</span></div>
      <div class="cx-grid">${items.map((c) => `
        <div class="cx-card conn-row" role="button" tabindex="0" data-open="${esc(c.slug)}" aria-label="${esc(c.name)} details">
          ${logo(c, 40)}
          <div class="cx-card-main">
            <div class="cx-card-name conn-name">${esc(c.name)}</div>
            <div class="cx-card-tag">${esc(c.tagline || c.description || '')}</div>
            <div class="cx-card-by">${c.org ? `${esc(c.type_label || '')} · your own ${esc(c.account_kind || 'account')}` : c.made_by ? `by ${esc(c.made_by)}` : esc(c.category || '')}</div>
          </div>
          <div class="cx-card-act">${actionChip(c)}</div>
        </div>`).join('')}</div>`).join('')
        : discoverAllConnected && !q ? `
        <div class="conn-empty cx-message">
          ${icon('i-check', 'conn-empty-ico')}
          <div class="conn-empty-title">You've connected everything available</div>
          <div class="conn-empty-sub">New connectors appear here as Kryex Labs adds them.</div>
          <button class="btn btn-outline btn-sm" data-tab="yours" style="margin-top:10px">See your connectors</button>
        </div>`
        : view.tab === 'yours' && !q ? `
        <div class="conn-empty cx-message">
          ${icon('i-link', 'conn-empty-ico')}
          <div class="conn-empty-title">Nothing connected yet</div>
          <div class="conn-empty-sub">Connect an account and Kryex Code can use it in your chats — as you, with your own permissions.</div>
          <button class="btn btn-outline btn-sm" data-tab="discover" style="margin-top:10px">Browse connectors</button>
        </div>`
        : `<div class="conn-empty cx-message">
          ${icon(q ? 'i-search' : 'i-link', 'conn-empty-ico')}
          <div class="conn-empty-title">${q ? 'No matches' : 'No connectors available yet'}</div>
          <div class="conn-empty-sub">${q ? `Nothing matches “${esc(view.q)}”.` : 'Kryex Labs adds connectors over time — they’ll appear here.'}</div>
        </div>`}`;

    el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { view.tab = b.dataset.tab; render(); }));
    const qi = $('#cx-q', el);
    qi?.addEventListener('input', () => {
      view.q = qi.value;
      const pos = qi.selectionStart;
      render();
      const again = $('#cx-q', content());
      again?.focus(); again?.setSelectionRange(pos, pos);
    });
    el.querySelectorAll('[data-open]').forEach((card) => {
      const open = () => { view = { ...view, mode: 'detail', slug: card.dataset.open }; confirmDisconnect = null; render(); content().scrollTop = 0; };
      card.addEventListener('click', (e) => { if (!e.target.closest('[data-connect]')) open(); });
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    });
    el.querySelectorAll('[data-connect]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); startConnect(b.dataset.connect); }));
  }

  function fmtMonth(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return isNaN(d) ? '—' : d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }
  function fmtDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  const link = (url, label) => url ? `<a class="cx-link" href="#" data-ext="${esc(url)}">${esc(label)}${icon('i-external', 'ico cx-link-ico')}</a>` : '';

  function primaryButton(c) {
    const st = state(c);
    if (busy[c.slug]) return `<button class="btn btn-sm" disabled><span class="kacc-spinner"></span> Working…</button>`;
    if (waiting?.slug === c.slug) return `<button class="btn btn-outline btn-sm" id="cx-cancel">Cancel</button>`;
    if (st === 'disabled') return `<button class="btn btn-sm" disabled title="Your organization turned this connector off">${icon('i-lock')} Turned off by your organization</button>`;
    if (st === 'unavailable') return `<button class="btn btn-sm" disabled title="${esc(UNAVAILABLE_TEXT)}">${UNAVAILABLE_TITLE}</button>`;
    if (st === 'connected') {
      return `<div class="cx-btn-group">
        <button class="btn btn-outline btn-sm" id="cx-reconnect">${icon('i-refresh')} Reconnect</button>
        <button class="btn btn-sm ${confirmDisconnect === c.slug ? 'btn-danger' : 'btn-outline'}" id="cx-disconnect">${confirmDisconnect === c.slug ? 'Click again to disconnect' : 'Disconnect'}</button>
      </div>`;
    }
    if (st === 'reauth') return `<button class="btn btn-primary btn-sm" id="cx-connect">${icon('i-refresh')} Reconnect</button>`;
    if (st === 'install') {
      return `<div class="cx-btn-group">
        <button class="btn btn-primary btn-sm" id="cx-install">Install on ${esc(c.name)}</button>
        <button class="btn btn-sm ${confirmDisconnect === c.slug ? 'btn-danger' : 'btn-outline'}" id="cx-disconnect">${confirmDisconnect === c.slug ? 'Click again to disconnect' : 'Disconnect'}</button>
      </div>`;
    }
    return `<button class="btn btn-primary btn-sm" id="cx-connect">Connect</button>`;
  }

  // "Installed on X · all repositories" line + manage links (GitHub Apps).
  function installLine(c) {
    const inst = c.connection?.install;
    if (!inst?.accounts?.length) return '';
    const parts = inst.accounts.map((a) => {
      const scope = a.repository_selection === 'all' ? 'all repositories' : 'selected repositories';
      return `<b>${esc(a.account)}</b> (${scope}) ${a.manage_url ? link(a.manage_url, 'Manage') : ''}`;
    });
    return `<div class="cx-strip-sub cx-install-line">Installed on ${parts.join(' · ')}</div>`;
  }

  function statusStrip(c) {
    const st = state(c);
    if (waiting?.slug === c.slug) {
      const installing = waiting.phase === 'install';
      return `<div class="cx-strip cx-strip-wait" aria-live="polite"><span class="kacc-spinner"></span>
        <div><b>${installing ? `Now install Kryex Code on your ${esc(c.name)} account in your browser.` : `Finish signing in to ${esc(c.name)} in your browser.`}</b>
        <div class="cx-strip-sub">${installing ? 'Pick the account and choose “All repositories” (or the ones you want). ' : ''}This updates by itself when you're done. <a href="#" class="cx-link" id="cx-reopen">Open the page again</a></div>
        ${waiting.slow && !installing ? `<div class="cx-help"><b>Taking a while?</b> ${helpText(c)}</div>` : ''}</div></div>`;
    }
    const f = failure[c.slug];
    if (f && st !== 'connected') {
      // The server's own message, and a Retry right here (not just a toast).
      const retry = st === 'unavailable' ? '' : `<div class="cx-strip-actions"><button class="btn btn-outline btn-sm" id="cx-retry">${icon('i-refresh')} Retry</button></div>`;
      return `<div class="cx-strip cx-strip-bad" role="alert">${icon('i-alert')}<div><b>${f.kind === 'connect' ? `Couldn't connect ${esc(c.name)}.` : "The sign-in didn't finish."}</b>
        <div class="cx-strip-sub" data-connect-error>${esc(f.error)}</div>
        ${f.kind === 'connect' ? '' : `<div class="cx-help">${helpText(c)}</div>`}${retry}</div></div>`;
    }
    if (st === 'unavailable') {
      return `<div class="cx-strip cx-strip-warn" data-unavailable-strip>${icon('i-alert')}<div><b>${UNAVAILABLE_TITLE}.</b>
        <div class="cx-strip-sub">${esc(UNAVAILABLE_TEXT)} This page updates by itself when it's ready.</div></div></div>`;
    }
    if (st === 'install') {
      // Whole sentences with the names inside, so each language can place them where its grammar needs (i18n phrases).
      const signedIn = c.connection.account_label
        ? `You're signed in as ${esc(c.connection.account_label)}, but Kryex Code isn't installed on your ${esc(c.name)} account yet.`
        : `You're signed in, but Kryex Code isn't installed on your ${esc(c.name)} account yet.`;
      return `<div class="cx-strip cx-strip-warn">${icon('i-alert')}<div><b>One more step.</b> <span>${signedIn}</span>
        <div class="cx-strip-sub">Click Install on ${esc(c.name)} and choose which repositories Kryex Code can work with. Until then it can't read or change your repositories.</div></div></div>`;
    }
    if (st === 'connected') {
      const who = c.connection.account_label ? ` as <b>${esc(c.connection.account_label)}</b>` : '';
      const since = fmtDate(c.connection.connected_at);
      return `<div class="cx-strip cx-strip-ok">${icon('i-check')}<div>${c.org ? 'Signed in' : 'Connected'}${who}${since ? ` · since ${esc(since)}` : ''}<div class="cx-strip-sub">Kryex Code uses ${esc(c.name)} as you, with your own permissions${c.org ? ', inside the access your organization gave you' : ''}.</div>${installLine(c)}</div></div>`;
    }
    if (st === 'reauth') return `<div class="cx-strip cx-strip-warn">${icon('i-alert')}<div><b>Reconnect needed.</b><div class="cx-strip-sub">${esc(c.name)} no longer accepts the saved sign-in. Reconnect to keep using it.</div></div></div>`;
    if (c.org && st === 'none') return `<div class="cx-strip cx-strip-muted">${icon('i-lock')}<div>Your organization set ${esc(c.name)} to use each person's own ${esc(c.account_kind || 'account')}.<div class="cx-strip-sub">Click <b>Connect</b> to sign in; your agent can use it right after.</div></div></div>`;
    if (st === 'disabled') return `<div class="cx-strip cx-strip-muted">${icon('i-lock')}<div>Your organization has turned off ${esc(c.name)}.<div class="cx-strip-sub">Ask your Kryex admin if you need it.</div></div></div>`;
    // What to expect on the provider's page, said BEFORE the click (e.g. Google: "hasn't verified this app" while
    // Google reviews Kryex; Atlassian: an admin allows Kryex once). The same text helps again if a sign-in stalls.
    if (!c.org && st === 'none' && c.user_help) return `<div class="cx-strip cx-strip-muted" data-connect-note>${icon('i-help')}<div><b>Before you connect</b><div class="cx-strip-sub">${esc(c.user_help)}</div></div></div>`;
    return '';
  }

  // What usually blocks a sign-in, for this connector. The catalog's own
  // help (e.g. Atlassian: an admin must allow Kryex once) comes first.
  function helpText(c) {
    if (c.org) return `If the page refuses your ${esc(c.account_kind || 'login')}, check it with your ${esc(c.type_label || '')} or Kryex admin, then click <b>Connect</b> again.`;
    // Catalog help usually says what to do next already; only add the
    // retry hint when it doesn't mention connecting again.
    if (c.user_help) return /\bconnect\b/i.test(c.user_help) ? esc(c.user_help) : `${esc(c.user_help)} Then click <b>Connect</b> again.`;
    return `If ${esc(c.name)}'s page shows an error or its Allow/Accept button stays greyed out, your ${esc(c.name)} or Kryex admin may need to allow Kryex first — ask them, then click <b>Connect</b> again.`;
  }

  function renderDetail(el, c) {
    const tools = c.tools || [];
    const blocked = tools.filter((t) => t.blocked).length;
    const order = { read: 0, write: 1, admin: 2 };
    const sorted = [...tools].sort((a, b) => (order[a.op_class] ?? 3) - (order[b.op_class] ?? 3) || a.name.localeCompare(b.name));
    el.innerHTML = `
      <button class="conn-back" id="cx-back">${icon('i-arrow-left')} Connectors</button>
      <div class="cx-hero">
        ${logo(c, 56)}
        <div class="cx-hero-main">
          <div class="cx-hero-name">${esc(c.name)}</div>
          <div class="cx-hero-tag">${esc(c.tagline || '')}</div>
        </div>
        <div class="cx-hero-act">${primaryButton(c)}</div>
      </div>
      ${statusStrip(c)}
      ${c.description ? `<p class="cx-desc">${esc(c.description)}</p>` : ''}

      <h3 class="set-subhead cx-h3">Tools <span class="cx-count">${tools.length}</span>${blocked ? `<span class="cx-blocked-note">${blocked} blocked by your organization</span>` : ''}</h3>
      ${tools.length ? `<div class="cx-tools">${sorted.map((t) => `
        <span class="cx-tool ${t.blocked ? 'blocked' : ''}" title="${esc(t.blocked ? 'Blocked by your organization' : (t.description || t.name))}">
          <span class="cx-tool-dot cx-dot-${esc(t.op_class)}" aria-hidden="true"></span>${esc(t.name)}${t.blocked ? icon('i-lock', 'ico cx-tool-lock') : ''}
        </span>`).join('')}</div>
        <div class="cx-legend"><span><i class="cx-tool-dot cx-dot-read"></i>Reads</span><span><i class="cx-tool-dot cx-dot-write"></i>Changes things</span><span><i class="cx-tool-dot cx-dot-admin"></i>Deletes or high impact — always asks first</span></div>`
        : `<div class="cx-muted">The tool list appears after the first connection.</div>`}

      <div class="cx-trust">${icon('i-shield')}<div>${c.org
        ? `Your organization set this connection up. Kryex Code runs it as you; your admin's access rules still apply, your sign-in is stored encrypted, and every call is recorded in your organization's audit log.`
        : `Only connect accounts you trust. Kryex Code acts with your permissions on ${esc(c.name)}, your organization can block tools, and every call is recorded in your organization's audit log.`}</div></div>

      <div class="cx-meta">
        <div><div class="cx-meta-k">${c.org ? 'Set up by' : 'Made by'}</div><div class="cx-meta-v">${c.made_by ? (c.made_by_url ? link(c.made_by_url, c.made_by) : esc(c.made_by)) : '—'}</div></div>
        <div><div class="cx-meta-k">${c.org ? 'Points to' : 'Connector URL'}</div><div class="cx-meta-v cx-mono">${esc(c.endpoint)}</div></div>
        <div><div class="cx-meta-k">Category</div><div class="cx-meta-v">${c.category ? `<span class="cx-pill">${esc(c.category)}</span>` : '—'}</div></div>
        <div><div class="cx-meta-k">Added</div><div class="cx-meta-v">${esc(fmtMonth(c.added_at))}</div></div>
        <div><div class="cx-meta-k">Sign-in</div><div class="cx-meta-v">${c.org ? `Your own ${esc(c.type_label || '')} ${esc(c.account_kind || 'account')}${c.mode === 'credentials' ? ' (entered on a Kryex page, tested, stored encrypted)' : ' (browser sign-in)'}` : `Required — your own ${esc(c.name)} account`}</div></div>
        <div><div class="cx-meta-k">More info</div><div class="cx-meta-v cx-links">${[link(c.docs_url, 'Documentation'), link(c.support_url, 'Support'), link(c.privacy_url, 'Privacy policy')].filter(Boolean).join('') || '—'}</div></div>
      </div>`;

    $('#cx-back', el).addEventListener('click', () => { view = { ...view, mode: 'list' }; confirmDisconnect = null; render(); });
    $('#cx-connect', el)?.addEventListener('click', () => startConnect(c.slug));
    $('#cx-retry', el)?.addEventListener('click', () => startConnect(c.slug));
    $('#cx-reconnect', el)?.addEventListener('click', () => startConnect(c.slug));
    $('#cx-install', el)?.addEventListener('click', () => startInstall(c.slug));
    $('#cx-cancel', el)?.addEventListener('click', stopWaiting);
    $('#cx-reopen', el)?.addEventListener('click', (e) => { e.preventDefault(); if (waiting?.url) openExternal(waiting.url); });
    $('#cx-disconnect', el)?.addEventListener('click', () => {
      if (confirmDisconnect !== c.slug) {
        confirmDisconnect = c.slug; render();
        setTimeout(() => { if (confirmDisconnect === c.slug) { confirmDisconnect = null; render(); } }, 4000);
        return;
      }
      confirmDisconnect = null; disconnect(c.slug);
    });
    el.querySelectorAll('[data-ext]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); openExternal(a.dataset.ext); }));
  }

  // ── actions ────────────────────────────────────────────────────────────
  function openExternal(url) {
    if (HAS_HOST) window.__hostCommand?.({ command: 'openExternalUrl', url });
    else window.open(url, '_blank', 'noopener');
  }
  function toast(msg, level = 'warn') { window.__kryexToast?.(msg, { level, duration: 6000 }); }

  async function startConnect(slug) {
    const c = bySlug(slug);
    if (!c || busy[slug]) return;
    stopWaiting(true);
    delete failure[slug];
    busy[slug] = true; render();
    const r = await rpc('/connectors/connect', { slug }).catch((e) => ({ ok: false, error: String(e?.message || e) }));
    busy[slug] = false;
    if (!r.ok || !r.authorize_url) {
      const msg = r.error || `Couldn't start connecting ${c.name}`;
      failure[slug] = { error: msg, kind: 'connect' };
      toast(msg);
      // Open its page so the message and Retry are right there.
      if (view.mode !== 'detail' || view.slug !== slug) { view = { ...view, mode: 'detail', slug }; }
      render();
      load(true);   // the server may now report it unavailable (or repaired)
      return;
    }
    openExternal(r.authorize_url);
    waiting = { slug, url: r.authorize_url, started: Date.now(), timer: null, phase: 'signin' };
    render();
    poll();
  }

  async function startInstall(slug) {
    const c = bySlug(slug);
    if (!c || busy[slug]) return;
    stopWaiting(true);
    busy[slug] = true; render();
    const r = await rpc('/connectors/install', { slug }).catch((e) => ({ ok: false, error: String(e?.message || e) }));
    busy[slug] = false;
    if (!r.ok || !r.install_url) {
      toast(r.error || `Couldn't open the ${c.name} install page`);
      render();
      return;
    }
    openExternal(r.install_url);
    waiting = { slug, url: r.install_url, started: Date.now(), timer: null, phase: 'install' };
    render();
    poll();
  }

  async function poll() {
    if (!waiting) return;
    const w = waiting;
    if (Date.now() - w.started > POLL_MAX_MS) {
      const c = bySlug(w.slug);
      failure[w.slug] = { error: `Kryex Code waited 10 minutes and ${c?.name || 'the service'} never finished the sign-in.` };
      stopWaiting();
      toast('Sign-in timed out — see the connector page for what usually causes this.');
      return;
    }
    if (!w.slow && Date.now() - w.started > SLOW_MS) { w.slow = true; render(); }
    const r = await rpc('/connectors/status', { slug: w.slug }).catch(() => null);
    if (r && !r.ok && bySlug(w.slug)?.org && /not found/i.test(r.error || '')) {
      // Access was removed while waiting.
      stopWaiting(); await load(true); toast('You no longer have access to that connection.'); return;
    }
    if (waiting !== w) return;   // cancelled or restarted meanwhile
    if (r?.ok && r.connection?.status === 'connected') {
      const c = bySlug(w.slug);
      waiting = null;
      await load(true);
      const installedOn = r.connection.install?.accounts?.map((a) => a.account).join(', ');
      toast(`${c?.name || 'Connector'} ${installedOn ? `installed on ${installedOn} and ` : ''}${c?.org ? 'signed in' : 'connected'}${r.connection.account_label ? ` as ${r.connection.account_label}` : ''}`, 'ok');
      render();
      return;
    }
    if (r?.ok && r.connection?.last_failure && w.phase !== 'install') {
      // The provider sent the person back with an error, or the exchange
      // failed: say so now instead of waiting for a sign-in that won't come.
      failure[w.slug] = r.connection.last_failure;
      stopWaiting();
      toast(`${bySlug(w.slug)?.name || 'The'} sign-in didn't finish — see why on the connector page.`);
      return;
    }
    if (r?.ok && r.connection?.status === 'needs_install' && w.phase !== 'install') {
      // Signed in -- the browser continues to the install page by itself.
      w.phase = 'install';
      await load(true);
      if (waiting === w) render();
    }
    w.timer = setTimeout(poll, POLL_MS);
  }

  function stopWaiting(silent) {
    if (waiting?.timer) clearTimeout(waiting.timer);
    waiting = null;
    if (!silent) render();
  }

  async function disconnect(slug) {
    const c = bySlug(slug);
    busy[slug] = true; render();
    const r = await rpc('/connectors/disconnect', { slug }).catch((e) => ({ ok: false, error: String(e?.message || e) }));
    busy[slug] = false;
    if (!r.ok) toast(r.error || `Couldn't disconnect ${c?.name || 'connector'}`);
    else toast(`${c?.name || 'Connector'} disconnected`, 'ok');
    await load(true);
    render();
  }

  // While the page is open: a cheap local version check; when the manifest
  // push moved it (an admin change, or Kryex repaired a connector), reload.
  function startVersionPoll() {
    if (versionTimer || !HAS_HOST) return;
    versionTimer = setInterval(async () => {
      if (!sectionOpen()) { clearInterval(versionTimer); versionTimer = null; return; }
      if (document.hidden) return;
      try {
        const r = await rpc('/connectors/version');
        const v = r?.version;
        if (typeof v !== 'number') return;
        if (lastVersion !== null && v !== lastVersion) {
          lastVersion = v;
          const unavailableBefore = new Set(all().filter((c) => state(c) === 'unavailable').map((c) => c.slug));
          await load(true);
          // A connector that just became connectable: clear its stale failure.
          all().forEach((c) => { if (unavailableBefore.has(c.slug) && state(c) !== 'unavailable') delete failure[c.slug]; });
          render();
        } else {
          lastVersion = v;
        }
      } catch { /* backend busy — next tick */ }
    }, VERSION_POLL_MS);
  }

  // ── lifecycle ──────────────────────────────────────────────────────────
  window.addEventListener('kryex:settings-section-shown', (e) => {
    if (e.detail?.section !== 'connectors') return;
    view = { mode: 'list', tab: all().some((c) => ['connected', 'reauth', 'install'].includes(state(c))) ? 'yours' : 'discover', q: '' };
    confirmDisconnect = null;
    render();
    load(!!data);
    startVersionPoll();
  });
  window.addEventListener('kryex:online', () => { if (sectionOpen()) load(true); });
  window.addEventListener('kryex:settings-preload', () => { if (!data) load(true); });
  // Returning to the app (e.g. after approving in the browser) re-checks right away.
  window.addEventListener('focus', () => { if (waiting) { clearTimeout(waiting.timer); poll(); } else if (sectionOpen()) load(true); });
  window.__kryexConnectorsSearchLabels = () => (data ? all().map((c) => c.name) : null);
  // Command palette: name + slug (to open the connector's own page) + its state.
  window.__kryexConnectorsForSearch = () => (data ? all().map((c) => ({ slug: c.slug, name: c.name, tagline: c.tagline || '', state: state(c) })) : null);
  window.__kryexOpenConnector = (slug) => { window.__kryexOpenSettings?.('connectors'); view = { mode: 'detail', slug, tab: 'discover', q: '' }; render(); };
})();
