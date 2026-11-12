/* Browser pane — the device catalogue (prototype/js/browser.js, and the agent's browser_set_viewport /
   browser_screenshot / browser_responsive_check through it).

   Each device is what the page itself will see: CSS viewport, device pixel ratio, mobile mode (touch, the mobile
   user agent, tap highlight, viewport meta). Sizes and pixel ratios are the manufacturers' published CSS
   viewports. Looked up loosely by name, so "iphone 18 pro max", "iPhone18ProMax", "s25 ultra" and "galaxy s25
   ultra" all resolve; any "<width>x<height>" also works. A dev picks one from the Device bar; the agent is asked for
   one by name and sees the same list. */
(() => {
  'use strict';
  const UA = {
    ios: (ver = '18_0') => `Mozilla/5.0 (iPhone; CPU iPhone OS ${ver} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${ver.split('_')[0]}.0 Mobile/15E148 Safari/604.1`,
    ipad: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    android: (model) => `Mozilla/5.0 (Linux; Android 15; ${model}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36`,
    androidTablet: (model) => `Mozilla/5.0 (Linux; Android 15; ${model}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36`,
    win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  };
  // [key, label, group, w, h, dpr, mobile, ua, aliases]
  const ROWS = [
    // phones — Apple
    ['iphone_se', 'iPhone SE', 'Phones', 375, 667, 2, true, UA.ios(), ['iphone se', 'se']],
    ['iphone_15', 'iPhone 15', 'Phones', 393, 852, 3, true, UA.ios(), ['iphone 15', 'iphone 16']],
    ['iphone_15_pro', 'iPhone 15 Pro', 'Phones', 393, 852, 3, true, UA.ios(), ['iphone 15 pro', 'iphone 16 pro']],
    ['iphone_15_pro_max', 'iPhone 15 Pro Max', 'Phones', 430, 932, 3, true, UA.ios(), ['iphone 15 pro max', 'iphone 15 plus', 'iphone 16 plus']],
    ['iphone_17', 'iPhone 17', 'Phones', 402, 874, 3, true, UA.ios('19_0'), ['iphone 17', 'iphone 17 pro']],
    ['iphone_17_pro_max', 'iPhone 17 Pro Max', 'Phones', 440, 956, 3, true, UA.ios('19_0'), ['iphone 17 pro max', 'iphone 16 pro max']],
    ['iphone_18_pro', 'iPhone 18 Pro', 'Phones', 402, 874, 3, true, UA.ios('20_0'), ['iphone 18 pro', 'iphone 18']],
    ['iphone_18_pro_max', 'iPhone 18 Pro Max', 'Phones', 440, 956, 3, true, UA.ios('20_0'), ['iphone 18 pro max', 'iphone 18 plus']],
    // phones — Android
    ['pixel_8', 'Pixel 8', 'Phones', 412, 915, 2.625, true, UA.android('Pixel 8'), ['pixel 8', 'pixel 8 pro', 'pixel']],
    ['pixel_9_pro', 'Pixel 9 Pro', 'Phones', 412, 924, 2.625, true, UA.android('Pixel 9 Pro'), ['pixel 9', 'pixel 9 pro', 'pixel 10']],
    ['galaxy_s24', 'Samsung Galaxy S24', 'Phones', 360, 780, 3, true, UA.android('SM-S921B'), ['galaxy s24', 's24', 'samsung s24']],
    ['galaxy_s24_ultra', 'Samsung Galaxy S24 Ultra', 'Phones', 384, 824, 3.75, true, UA.android('SM-S928B'), ['galaxy s24 ultra', 's24 ultra']],
    ['galaxy_s25', 'Samsung Galaxy S25', 'Phones', 360, 780, 3, true, UA.android('SM-S931B'), ['galaxy s25', 's25', 'samsung s25']],
    ['galaxy_s25_ultra', 'Samsung Galaxy S25 Ultra', 'Phones', 384, 824, 3.75, true, UA.android('SM-S938B'), ['galaxy s25 ultra', 's25 ultra', 'samsung s25 ultra', 's25ultra']],
    ['galaxy_a55', 'Samsung Galaxy A55', 'Phones', 360, 800, 3, true, UA.android('SM-A556B'), ['galaxy a55', 'galaxy a', 'budget android']],
    ['oneplus_12', 'OnePlus 12', 'Phones', 412, 919, 3.5, true, UA.android('CPH2581'), ['oneplus', 'oneplus 12']],
    ['small_phone', 'Small phone (360×640)', 'Phones', 360, 640, 2, true, UA.android('Android'), ['small phone', 'small mobile', 'small']],
    // foldables
    ['galaxy_z_fold_closed', 'Galaxy Z Fold (cover screen)', 'Foldables', 344, 882, 2.625, true, UA.android('SM-F956B'), ['z fold closed', 'fold cover', 'z fold cover', 'galaxy fold closed']],
    ['galaxy_z_fold_open', 'Galaxy Z Fold (unfolded)', 'Foldables', 674, 758, 2.625, true, UA.androidTablet('SM-F956B'), ['z fold', 'galaxy z fold', 'fold open', 'z fold open', 'samsung fold', 'galaxy fold']],
    ['galaxy_z_flip', 'Galaxy Z Flip', 'Foldables', 360, 878, 3, true, UA.android('SM-F741B'), ['z flip', 'galaxy flip', 'flip']],
    ['pixel_fold_open', 'Pixel Fold (unfolded)', 'Foldables', 701, 841, 2.5, true, UA.androidTablet('Pixel Fold'), ['pixel fold']],
    ['surface_duo', 'Surface Duo', 'Foldables', 540, 720, 2.5, true, UA.androidTablet('Surface Duo'), ['surface duo', 'duo']],
    // tablets
    ['ipad_mini', 'iPad Mini', 'Tablets', 744, 1133, 2, true, UA.ipad, ['ipad mini']],
    ['ipad_air', 'iPad Air', 'Tablets', 820, 1180, 2, true, UA.ipad, ['ipad air', 'ipad', 'tablet']],
    ['ipad_pro_11', 'iPad Pro 11"', 'Tablets', 834, 1194, 2, true, UA.ipad, ['ipad pro 11', 'ipad pro']],
    ['ipad_pro_13', 'iPad Pro 13"', 'Tablets', 1032, 1376, 2, true, UA.ipad, ['ipad pro 13', 'ipad pro 12.9', 'large tablet']],
    ['galaxy_tab_s9', 'Samsung Galaxy Tab S9', 'Tablets', 800, 1280, 2, true, UA.androidTablet('SM-X710'), ['galaxy tab', 'tab s9', 'android tablet']],
    ['surface_pro', 'Surface Pro', 'Tablets', 912, 1368, 2, true, UA.win, ['surface pro', 'surface']],
    // laptops & desktops
    ['laptop_13', 'Laptop 13" (1280×800)', 'Laptops & desktops', 1280, 800, 2, false, UA.mac, ['laptop', 'laptop 13', 'macbook air', 'small laptop']],
    ['laptop_15', 'Laptop 15" (1440×900)', 'Laptops & desktops', 1440, 900, 2, false, UA.mac, ['laptop 15', 'macbook pro', 'laptop l', 'desktop small']],
    ['desktop_hd', 'Desktop 1920×1080', 'Laptops & desktops', 1920, 1080, 1, false, UA.win, ['desktop', 'full hd', '1080p', 'windows desktop', 'hd']],
    ['desktop_qhd', 'Desktop 2560×1440', 'Laptops & desktops', 2560, 1440, 1, false, UA.win, ['qhd', '1440p', '2k', 'large desktop']],
    ['desktop_4k', 'Desktop 4K', 'Laptops & desktops', 3840, 2160, 1, false, UA.win, ['4k', 'uhd', 'desktop 4k']],
  ];
  const DEVICES = {};
  const byAlias = new Map();
  for (const [key, label, group, w, h, dpr, mobile, ua, aliases] of ROWS) {
    DEVICES[key] = { key, label, group, w, h, dpr, mobile, ua };
    for (const a of [key, label, ...aliases]) byAlias.set(norm(a), key);
  }
  // "iPhone18ProMax" -> "iphone 18 pro max": split letters from digits and camel-case humps before squashing.
  function norm(s) {
    return String(s || '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/["']/g, '')
      .replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2').replace(/[^a-z0-9.]+/g, ' ').trim();
  }

  /** A device by name (loose), with optional orientation: "iphone 18 pro max landscape". Also "412x915".
      Returns {key,label,group,w,h,dpr,mobile,ua,landscape} or null. */
  function find(name) {
    let n = norm(name);
    if (!n) return null;
    let landscape = false;
    if (/\blandscape\b/.test(n)) { landscape = true; n = n.replace(/\blandscape\b/, '').trim(); }
    if (/\bportrait\b/.test(n)) n = n.replace(/\bportrait\b/, '').trim();
    const dims = /^(\d{3,4})\s*x\s*(\d{3,4})(?:\s*(\d(?:\.\d+)?)\s*x?)?$/.exec(n);   // "1280x800", "1280 x 800 @2x" (the @ is squashed by norm)
    if (dims) {
      const w = +dims[1], h = +dims[2], dpr = dims[3] ? +dims[3] : (w < 1024 ? 2 : 1);
      return { key: 'custom', label: `${w}×${h}`, group: 'Custom', w, h, dpr, mobile: w < 1024, ua: w < 1024 ? UA.android('Android') : UA.win, landscape: false };
    }
    let key = byAlias.get(n);
    if (!key) {
      // Closest alias that contains every word of the query (so "s25 ultra samsung" still lands).
      const words = n.split(' ');
      let best = null, bestLen = Infinity;
      for (const [alias, k] of byAlias) {
        if (words.every((w) => alias.includes(w)) && alias.length < bestLen) { best = k; bestLen = alias.length; }
      }
      key = best;
    }
    if (!key) return null;
    const d = { ...DEVICES[key], landscape };
    if (landscape) { const w = d.w; d.w = d.h; d.h = w; d.label += ' (landscape)'; }
    return d;
  }
  /** The catalogue grouped for a menu: [{group, devices:[...]}, ...] */
  function groups() {
    const out = [];
    for (const d of Object.values(DEVICES)) {
      let g = out.find((x) => x.group === d.group);
      if (!g) out.push(g = { group: d.group, devices: [] });
      g.devices.push(d);
    }
    return out;
  }
  function names() { return Object.values(DEVICES).map((d) => d.label); }

  window.__kryexDevices = { DEVICES, find, groups, names, UA };
})();
