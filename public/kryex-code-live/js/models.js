/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Model manager (single owner of everything model-related)

   Owns BOTH:
     • the composer model-picker popover (#model-menu + #model-chip), and
     • the Settings → Models section (list, add/edit form, discovery).

   Previously the picker was rendered twice — static markup bound by
   prototype.js, then re-rendered by data.js in host mode — which detached
   every bound handler ("Manage models…" went dead). One renderer, one
   binding pass, no stale nodes.

   Dual mode, same data shapes end to end:
     HOST      → real backend RPC (/models/list|save|delete|set-active|
                 test|discover) via window.__rpc from bridge.js.
     PROTOTYPE → localStorage-backed simulation with identical response
                 shapes, so the whole flow is exercisable in a plain
                 browser and the host wiring never diverges from the UI.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MASK = '__MASKED__';

  /* ── Provider registry — drives the dynamic form ─────────────────────── */
  // Real, confirmed live bug this closes: OpenRouter used to be entered
  // under the generic "OpenAI (or compatible)" entry — which defaults its
  // endpoint to REAL OpenAI unless the user manually opens Advanced and
  // overrides it. A user who never did that got their OpenRouter key
  // (sk-or-v1...) sent straight to api.openai.com, which correctly
  // rejected it with OpenAI's own "Incorrect API key" error — genuinely
  // confusing, since the key WAS valid, just for a different endpoint the
  // UI never made clear was in play. OpenRouter is its own first-class
  // entry now, with the right default endpoint baked in — no manual
  // override needed for the common case. 'openai' keeps its OWN endpoint
  // field in the SIMPLE flow (not behind Advanced) for the SAME reason —
  // "or compatible" means the endpoint is central to that entry's whole
  // purpose (Groq, Together, a local proxy, anything else that speaks the
  // OpenAI wire format), not an edge case to hide.
  const PROVIDER_ORDER = [
    'anthropic', 'openai', 'openrouter', 'gemini', 'azure-openai', 'mistral', 'deepseek',
    'custom', 'groq', 'together', 'fireworks', 'cohere', 'xai', 'perplexity',
    'cerebras', 'deepinfra', 'nvidia', 'bedrock-key', 'ollama', 'lmstudio', 'bedrock',
    'vertex-gemini', 'vertex-anthropic',
  ];
  // `popular: true` drives the Popular/Other split in the provider picker
  // (see providerPickerHtml) — an editorial call the user made directly
  // (which providers Kryex leads with), not a claim about this app's own
  // usage data. 'custom' is deliberately first in Other, not Popular —
  // same placement convention the reference picker itself used for its
  // own generic escape-hatch entry.
  const PROVIDERS = {
    'anthropic':    { name: 'Anthropic',              key: true,  base: 'https://api.anthropic.com/v1/messages', ver: '2023-06-01',
                      popular: true,
                      hint: 'Direct Anthropic API. Model ID like claude-opus-4-8.' },
    'azure-openai': { name: 'Azure OpenAI / AI Foundry', key: true, base: 'https://YOUR-RESOURCE.openai.azure.com', ver: '2024-06-01',
                      endpointUpfront: true, popular: true,
                      // Real, confirmed live incident: this used to say "AI
                      // Foundry endpoints work the same way", which is only
                      // true for GPT deployments — Foundry's "Models as a
                      // Service" catalog also hosts Claude/Llama/Mistral/etc
                      // over THEIR OWN native API (e.g. Claude at
                      // .../anthropic/v1/messages), not this Azure OpenAI
                      // chat-completions shape, and pointing this provider
                      // at one produced a confusing 401 with no hint why.
                      hint: 'For GPT models deployed via Azure OpenAI — your bare resource endpoint below is required (https://YOUR-RESOURCE.openai.azure.com), and Model ID is your deployment name. A non-OpenAI Foundry model (Claude, Llama, Mistral, …) uses its own provider below instead, with this same endpoint URL.' },
    'openai':       { name: 'OpenAI (or compatible)', key: true,  base: 'https://api.openai.com/v1', endpointUpfront: true,
                      popular: true,
                      hint: 'Any OpenAI-compatible server works — change the endpoint URL.' },
    'openrouter':   { name: 'OpenRouter',             key: true,  base: 'https://openrouter.ai/api/v1',
                      popular: true,
                      hint: 'One key, hundreds of models from many providers.' },
    'gemini':       { name: 'Google Gemini',          key: true,  base: 'https://generativelanguage.googleapis.com',
                      popular: true },
    'mistral':      { name: 'Mistral',                key: true,  base: 'https://api.mistral.ai/v1',
                      popular: true },
    'deepseek':     { name: 'DeepSeek',                key: true, base: 'https://api.deepseek.com',
                      popular: true,
                      hint: 'DeepSeek’s own direct API — OpenAI-compatible.' },
    // Real, documented, publicly OpenAI-compatible endpoints — same
    // confidence level as DeepSeek, not guessed. Anything NOT on this list
    // (the long tail of routers/gateways/resellers) goes through 'custom'
    // below instead of a fabricated entry — see 'custom's own comment.
    'groq':         { name: 'Groq',                   key: true, base: 'https://api.groq.com/openai/v1',
                      hint: 'Groq’s own direct API — OpenAI-compatible, known for very fast inference.' },
    'together':     { name: 'Together AI',            key: true, base: 'https://api.together.ai/v1',
                      hint: 'Together AI’s own direct API — OpenAI-compatible.' },
    'fireworks':    { name: 'Fireworks AI',           key: true, base: 'https://api.fireworks.ai/inference/v1',
                      hint: 'Fireworks AI’s own direct API — OpenAI-compatible.' },
    'cohere':       { name: 'Cohere',                 key: true, base: 'https://api.cohere.ai/compatibility/v1',
                      hint: 'Cohere’s OpenAI-compatible endpoint (their Compatibility API).' },
    'xai':          { name: 'xAI (Grok)',             key: true, base: 'https://api.x.ai/v1',
                      hint: 'xAI’s own direct API — OpenAI-compatible.' },
    'perplexity':   { name: 'Perplexity',             key: true, base: 'https://api.perplexity.ai',
                      hint: 'Perplexity’s own direct API — OpenAI-compatible.' },
    'cerebras':     { name: 'Cerebras',                key: true, base: 'https://api.cerebras.ai/v1',
                      hint: 'Cerebras’s own direct API — OpenAI-compatible, wafer-scale inference.' },
    'deepinfra':    { name: 'DeepInfra',               key: true, base: 'https://api.deepinfra.com/v1/openai',
                      hint: 'DeepInfra’s own direct API — OpenAI-compatible.' },
    'nvidia':       { name: 'NVIDIA NIM',              key: true, base: 'https://integrate.api.nvidia.com/v1',
                      hint: 'NVIDIA’s hosted model catalog (build.nvidia.com) — OpenAI-compatible.' },
    // The honest escape hatch for everything else — a real router/gateway/
    // reseller Kryex doesn't have a verified endpoint for. No default URL
    // exists anywhere for this provider on purpose: it always has to be
    // typed in, and Kryex fails loudly rather than guessing one (same
    // "never fabricate an endpoint" rule this whole page follows).
    'bedrock-key':  { name: 'AWS Bedrock (API key)',  key: true, base: 'https://bedrock-mantle.us-east-1.api.aws/v1',
                      hint: 'Uses a Bedrock API key (not IAM credentials) on Bedrock’s OpenAI-compatible endpoint — Qwen, gpt-oss, DeepSeek and other open models. Claude isn’t served here. The region is part of the endpoint URL (Advanced) and the model must be enabled for your AWS account.' },
    'custom':       { name: 'Custom',                 key: true, base: '', endpointUpfront: true,
                      hint: 'Point at any OpenAI-compatible endpoint — your own proxy, gateway, or a provider not listed here. Endpoint URL is required, there’s no default to guess.' },
    'ollama':       { name: 'Ollama (local)',         key: false, base: 'http://localhost:11434',
                      hint: 'No API key needed. Make sure Ollama is running.' },
    'lmstudio':     { name: 'LM Studio (local)',      key: false, base: 'http://localhost:1234/v1',
                      hint: 'No API key needed. Start the LM Studio local server first.' },
    'bedrock':      { name: 'AWS Bedrock',            key: false, aws: true,
                      hint: 'Authenticates with AWS credentials (SigV4), not an API key.' },
    // Google Vertex AI (the user's own GCP project) — authenticates with a
    // whole service-account JSON file (a private key inside it), not a
    // plain API key, so it gets the same kind of special key-block AWS gets
    // above. Two entries, not one, because Vertex hosts both Gemini's own
    // models and Anthropic's Claude as a partner offering, with genuinely
    // different wire formats underneath — same reasoning Azure OpenAI vs. a
    // Foundry-hosted Claude deployment already use two separate entries for.
    'vertex-gemini': { name: 'Google Vertex AI (Gemini)', key: true, vertex: true,
                      hint: 'Your own Google Cloud project, via Vertex AI — upload the service account JSON key file (IAM → Service Accounts → Keys → Create new key → JSON). Model ID e.g. gemini-2.5-flash, gemini-2.5-pro.' },
    'vertex-anthropic': { name: 'Google Vertex AI (Claude)', key: true, vertex: true,
                      hint: 'Claude through your own Google Cloud project (Vertex AI’s Anthropic partner models) — same service account JSON as Vertex Gemini. The model must be enabled in your project’s Model Garden first. Model ID e.g. claude-opus-4-5.' },
  };

  /* ── Input-capability directory — text-only vs. text+image(+pdf) ────────
     Nothing backend-side tracks this proactively today (confirmed by
     direct code search before writing this — the only related thing,
     vision_incapable.json, is REACTIVE: it only ever learns a model can't
     take images AFTER a real API call already failed on one, and it never
     reaches the frontend at all). So this is a maintained, best-effort
     directory, not derived data — and it defaults to text-only whenever
     genuinely unsure, deliberately: claiming vision/PDF support a model
     doesn't have fails at attach-time with a confusing provider error;
     under-claiming it just means someone doesn't see an "image" tag next
     to a model that would've actually accepted one — the safer direction
     to be wrong in.

     Resolution order: (1) provider-level default, (2) a model_id-substring
     override list that applies REGARDLESS of provider — needed because a
     single provider entry (openai, or any future aggregator like
     OpenRouter) can front wildly different underlying models. Never
     mentions markitdown/doc-extraction anywhere — that's server-side text
     normalization for tools like read_file, an unrelated concern from "can
     this model itself accept a raw image/PDF attachment." */
  const PROVIDER_DEFAULT_INPUTS = {
    'anthropic':    'image+pdf',   // Claude 3+ — native vision + PDF document blocks
    'gemini':       'image+pdf',   // Gemini is natively multimodal, PDF included
    'azure-openai': 'text',        // varies a lot by deployment; see model_id overrides below
    'openai':       'text',        // ditto
    'openrouter':   'text',        // fronts wildly different models — the model_id overrides below are what actually carry signal here
    'mistral':      'text',        // base Mistral text models — Pixtral is the exception (below)
    'deepseek':     'text',        // DeepSeek's chat/reasoner models are text-only today
    'groq':         'text',        // fronts several open models; no reliable single-capability signal
    'together':     'text',        // same — a catalog of many different open models
    'fireworks':    'text',        // same
    'cohere':       'text',        // Cohere's Command family is text-only
    'xai':          'text',        // some Grok models are vision-capable but not reliably enough to default to it
    'perplexity':   'text',        // Perplexity's own models are text (search-augmented, not multimodal)
    'custom':       'text',        // genuinely unknown — could be anything, text is the safe default
    'cerebras':     'text',        // fronts a curated set of open text models
    'deepinfra':    'text',        // a large catalog of many different open models; no reliable single signal
    'bedrock-key':  'text',        // Qwen vision (qwen3-vl) is caught by the -vl id override below
    'nvidia':       'text',        // NIM catalog spans many models; no reliable single signal
    'ollama':       'text',        // wildly varies by what the user pulled; no reliable signal
    'lmstudio':     'text',        // same
    'bedrock':      'text',        // varies by underlying model; see overrides below
    'vertex-gemini':    'image+pdf',  // same underlying Gemini models as the 'gemini' entry above
    'vertex-anthropic': 'image+pdf',  // same underlying Claude models as 'anthropic' above
  };
  // [pattern, capability] — first match wins, checked against the lowercased
  // model_id. Deliberately conservative: only patterns reasonably confident
  // about, not a guess for every model name that might exist.
  const MODEL_ID_INPUT_OVERRIDES = [
    [/claude/,                    'image+pdf'],
    [/gemini/,                    'image+pdf'],
    [/gpt-4o|gpt-5|gpt-4\.1/,     'image'],       // vision confirmed; not claiming native PDF here
    [/\bo3\b|\bo4\b/,             'image'],
    [/pixtral/,                   'image'],       // Mistral's vision family — no native PDF
    [/llava|bakllava|moondream|vision|-vl\b|\bvl-/, 'image'],  // generic local vision-tagged models
    // Real, reported gap: this table had no entry for Xiaomi's MiMo family
    // at all, so xiaomi/mimo-v2.5 (genuinely omnimodal — a real 729M-param
    // ViT vision encoder, per Xiaomi's own docs) silently fell back to the
    // openrouter provider default ('text'), showing no Vision pill even
    // though it can actually take images. Confirmed directly (not a
    // guess): sent a real image straight to OpenRouter for both variants —
    // xiaomi/mimo-v2.5 accepted it; xiaomi/mimo-v2.5-pro came back "No
    // endpoints found that support image input" (OpenRouter simply hasn't
    // wired a vision-capable backend route for the -pro variant yet, even
    // though the underlying model family supports it) — hence the negative
    // lookahead excluding any id with "-pro" in it, so this stays accurate
    // for both variants rather than trading one false negative for a new
    // false positive.
    [/\bmimo\b(?!.*-pro)/,        'image'],
  ];
  function inputsFor(m) {
    const modelId = String(m?.model_id || m?.id || '').toLowerCase();
    let guess = PROVIDER_DEFAULT_INPUTS[m?.provider] || 'text';
    for (const [pat, cap] of MODEL_ID_INPUT_OVERRIDES) {
      if (pat.test(modelId)) { guess = cap; break; }
    }
    // Real, OBSERVED evidence — from an actual call that either succeeded
    // or was rejected with a real image attached (see code_agent.py's
    // vision-recovery path and its new positive mirror,
    // _VISION_CAPABLE_MODELS/vision_capable.json) — always wins over this
    // static guess table, in EITHER direction. Real, live report this
    // exists for: the tooltip said "text" for a model that had just
    // successfully read a real image; the static table simply didn't know
    // that model's family. Never both flags true at once (see
    // _models_list_payload's own comment on why), but coded independently
    // rather than assuming that invariant here too.
    // What the ADMIN of a Kryex-provided model said it accepts (the cloud's /v1/models `inputs`,
    // synced onto the managed entry). It replaces only the static guess; real observed evidence
    // below still wins.
    if (m?.inputs === 'text' || m?.inputs === 'image' || m?.inputs === 'image+pdf') guess = m.inputs;
    if (m?.vision_capable_observed) return guess === 'image+pdf' ? guess : 'image';
    if (m?.vision_incapable_observed) return 'text';
    return guess;
  }
  window.__kryexInputsFor = inputsFor;
  // Whether this model's thinking can be shown in the chat as it works ("Show thinking"). The backend works it out per
  // model (effort_caps.shows_thinking; a Kryex model carries the cloud's answer).
  const THINK_YES = 'Shows its thinking as it works';
  const THINK_NO = 'Keeps its thinking private';
  const thinkingLabel = (m) => (m?.shows_thinking ? THINK_YES : THINK_NO);

  function inputsLabel(cap) {
    return cap === 'image+pdf' ? 'text, image, pdf' : cap === 'image' ? 'text, image' : 'text';
  }
  const provName = (p) => PROVIDERS[p]?.name || p || '';

  /* ── Provider marks — real, currentColor brand SVGs (never full-color) ──
     Same monochrome, single-tone treatment already used everywhere a
     provider mark appears in Kryex today, so this page doesn't invent a
     second visual language for the exact same logos. Real, verified marks
     only, sourced two ways: (1) copied verbatim from the marks the Kryex
     Labs marketing site (kryex-labs-webapp) already ships in
     components/BrandIcons.tsx — anthropic/openai/gemini/mistral/bedrock
     (AWS)/ollama/azure-openai/meta/deepseek/moonshotai/kimi/zai/xai/
     huggingface; (2) for marks the marketing site doesn't carry (it
     doesn't compare Kryex against these), pulled live from Simple Icons
     (simpleicons.org, CC0) — openrouter/qwen/perplexity/nvidia/databricks.
     Only 'lmstudio' has no verified real mark anywhere and falls back to
     the plain generic glyph — a wrong or stale brand mark is worse than
     an honest generic one. */
  const PROVIDER_LOGO_SVG = {
    anthropic: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.3041 3.541h-3.6718l6.696 16.918H24Zm-10.6082 0L0 20.459h3.7442l1.3693-3.5527h7.0052l1.3693 3.5528h3.7442L10.5363 3.5409Zm-.3712 10.2232 2.2914-5.9456 2.2914 5.9456Z"/></svg>',
    openai: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/></svg>',
    gemini: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"/></svg>',
    mistral: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.143 3.429v3.428h-3.429v3.429h-3.428V6.857H6.857V3.43H3.43v13.714H0v3.428h10.286v-3.428H6.857v-3.429h3.429v3.429h3.429v-3.429h3.428v3.429h-3.428v3.428H24v-3.428h-3.43V3.429z"/></svg>',
    bedrock: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.763 10.036c0 .296.032.535.088.71.064.176.144.368.256.576.04.063.056.127.056.183 0 .08-.048.16-.152.24l-.503.335a.383.383 0 0 1-.208.072c-.08 0-.16-.04-.239-.112a2.47 2.47 0 0 1-.287-.375 6.18 6.18 0 0 1-.248-.471c-.622.734-1.405 1.101-2.347 1.101-.67 0-1.205-.191-1.596-.574-.391-.384-.59-.894-.59-1.533 0-.678.239-1.23.726-1.644.487-.415 1.133-.623 1.955-.623.272 0 .551.024.846.064.296.04.6.104.918.176v-.583c0-.607-.127-1.03-.375-1.277-.255-.248-.686-.367-1.3-.367-.28 0-.568.031-.863.103-.295.072-.583.16-.862.272a2.287 2.287 0 0 1-.28.104.488.488 0 0 1-.127.023c-.112 0-.168-.08-.168-.247v-.391c0-.128.016-.224.056-.28a.597.597 0 0 1 .224-.167c.279-.144.614-.264 1.005-.36a4.84 4.84 0 0 1 1.246-.151c.95 0 1.644.216 2.091.647.439.43.662 1.085.662 1.963v2.586zm-3.24 1.214c.263 0 .534-.048.822-.144.287-.096.543-.271.758-.51.128-.152.224-.32.272-.512.047-.191.08-.423.08-.694v-.335a6.66 6.66 0 0 0-.735-.136 6.02 6.02 0 0 0-.75-.048c-.535 0-.926.104-1.19.32-.263.215-.39.518-.39.917 0 .375.095.655.295.846.191.2.47.296.838.296zm6.41.862c-.144 0-.24-.024-.304-.08-.064-.048-.12-.16-.168-.311L7.586 5.55a1.398 1.398 0 0 1-.072-.32c0-.128.064-.2.191-.2h.783c.151 0 .255.025.31.08.065.048.113.16.16.312l1.342 5.284 1.245-5.284c.04-.16.088-.264.151-.312a.549.549 0 0 1 .32-.08h.638c.152 0 .256.025.32.08.063.048.12.16.151.312l1.261 5.348 1.381-5.348c.048-.16.104-.264.16-.312a.52.52 0 0 1 .311-.08h.743c.127 0 .2.065.2.2 0 .04-.009.08-.017.128a1.137 1.137 0 0 1-.056.2l-1.923 6.17c-.048.16-.104.263-.168.311a.51.51 0 0 1-.303.08h-.687c-.151 0-.255-.024-.32-.08-.063-.056-.119-.16-.15-.32l-1.238-5.148-1.23 5.14c-.04.16-.087.264-.15.32-.065.056-.177.08-.32.08zm10.256.215c-.415 0-.83-.048-1.229-.143-.399-.096-.71-.2-.918-.32-.128-.071-.215-.151-.247-.223a.563.563 0 0 1-.048-.224v-.407c0-.167.064-.247.183-.247.048 0 .096.008.144.024.048.016.12.048.2.08.271.12.566.215.878.279.319.064.63.096.95.096.502 0 .894-.088 1.165-.264a.86.86 0 0 0 .415-.758.777.777 0 0 0-.215-.559c-.144-.151-.416-.287-.807-.415l-1.157-.36c-.583-.183-1.014-.454-1.277-.813a1.902 1.902 0 0 1-.4-1.158c0-.335.073-.63.216-.886.144-.255.335-.479.575-.654.24-.184.51-.32.83-.415.32-.096.655-.136 1.006-.136.175 0 .359.008.535.032.183.024.35.056.518.088.16.04.312.08.455.127.144.048.256.096.336.144a.69.69 0 0 1 .24.2.43.43 0 0 1 .071.263v.375c0 .168-.064.256-.184.256a.83.83 0 0 1-.303-.096 3.652 3.652 0 0 0-1.532-.311c-.455 0-.815.071-1.062.223-.248.152-.375.383-.375.71 0 .224.08.416.24.567.159.152.454.304.877.44l1.134.358c.574.184.99.44 1.237.767.247.327.367.702.367 1.117 0 .343-.072.655-.207.926-.144.272-.336.511-.583.703-.248.2-.543.343-.886.447-.36.111-.734.167-1.142.167zM21.698 16.207c-2.626 1.94-6.442 2.969-9.722 2.969-4.598 0-8.74-1.7-11.87-4.526-.247-.223-.024-.527.272-.351 3.384 1.963 7.559 3.153 11.877 3.153 2.914 0 6.114-.607 9.06-1.852.439-.2.814.287.383.607zM22.792 14.961c-.336-.43-2.22-.207-3.074-.103-.255.032-.295-.192-.063-.36 1.5-1.053 3.967-.75 4.254-.399.287.36-.08 2.826-1.485 4.007-.215.184-.423.088-.327-.151.32-.79 1.03-2.57.695-2.994z"/></svg>',
    ollama: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.361 10.26a.894.894 0 0 0-.558.47l-.072.148.001.207c0 .193.004.217.059.353.076.193.152.312.291.448.24.238.51.3.872.205a.86.86 0 0 0 .517-.436.752.752 0 0 0 .08-.498c-.064-.453-.33-.782-.724-.897a1.06 1.06 0 0 0-.466 0zm-9.203.005c-.305.096-.533.32-.65.639a1.187 1.187 0 0 0-.06.52c.057.309.31.59.598.667.362.095.632.033.872-.205.14-.136.215-.255.291-.448.055-.136.059-.16.059-.353l.001-.207-.072-.148a.894.894 0 0 0-.565-.472 1.02 1.02 0 0 0-.474.007Zm4.184 2c-.131.071-.223.25-.195.383.031.143.157.288.353.407.105.063.112.072.117.136.004.038-.01.146-.029.243-.02.094-.036.194-.036.222.002.074.07.195.143.253.064.052.076.054.255.059.164.005.198.001.264-.03.169-.082.212-.234.15-.525-.052-.243-.042-.28.087-.355.137-.08.281-.219.324-.314a.365.365 0 0 0-.175-.48.394.394 0 0 0-.181-.033c-.126 0-.207.03-.355.124l-.085.053-.053-.032c-.219-.13-.259-.145-.391-.143a.396.396 0 0 0-.193.032zm.39-2.195c-.373.036-.475.05-.654.086-.291.06-.68.195-.951.328-.94.46-1.589 1.226-1.787 2.114-.04.176-.045.234-.045.53 0 .294.005.357.043.524.264 1.16 1.332 2.017 2.714 2.173.3.033 1.596.033 1.896 0 1.11-.125 2.064-.727 2.493-1.571.114-.226.169-.372.22-.602.039-.167.044-.23.044-.523 0-.297-.005-.355-.045-.531-.288-1.29-1.539-2.304-3.072-2.497a6.873 6.873 0 0 0-.855-.031zm.645.937a3.283 3.283 0 0 1 1.44.514c.223.148.537.458.671.662.166.251.26.508.303.82.02.143.01.251-.043.482-.08.345-.332.705-.672.957a3.115 3.115 0 0 1-.689.348c-.382.122-.632.144-1.525.138-.582-.006-.686-.01-.853-.042-.57-.107-1.022-.334-1.35-.68-.264-.28-.385-.535-.45-.946-.03-.192.025-.509.137-.776.136-.326.488-.73.836-.963.403-.269.934-.46 1.422-.512.187-.02.586-.02.773-.002zm-5.503-11a1.653 1.653 0 0 0-.683.298C5.617.74 5.173 1.666 4.985 2.819c-.07.436-.119 1.04-.119 1.503 0 .544.064 1.24.155 1.721.02.107.031.202.023.208a8.12 8.12 0 0 1-.187.152 5.324 5.324 0 0 0-.949 1.02 5.49 5.49 0 0 0-.94 2.339 6.625 6.625 0 0 0-.023 1.357c.091.78.325 1.438.727 2.04l.13.195-.037.064c-.269.452-.498 1.105-.605 1.732-.084.496-.095.629-.095 1.294 0 .67.009.803.088 1.266.095.555.288 1.143.503 1.534.071.128.243.393.264.407.007.003-.014.067-.046.141a7.405 7.405 0 0 0-.548 1.873c-.062.417-.071.552-.071.991 0 .56.031.832.148 1.279L3.42 24h1.478l-.05-.091c-.297-.552-.325-1.575-.068-2.597.117-.472.25-.819.498-1.296l.148-.29v-.177c0-.165-.003-.184-.057-.293a.915.915 0 0 0-.194-.25 1.74 1.74 0 0 1-.385-.543c-.424-.92-.506-2.286-.208-3.451.124-.486.329-.918.544-1.154a.787.787 0 0 0 .223-.531c0-.195-.07-.355-.224-.522a3.136 3.136 0 0 1-.817-1.729c-.14-.96.114-2.005.69-2.834.563-.814 1.353-1.336 2.237-1.475.199-.033.57-.028.776.01.226.04.367.028.512-.041.179-.085.268-.19.374-.431.093-.215.165-.333.36-.576.234-.29.46-.489.822-.729.413-.27.884-.467 1.352-.561.17-.035.25-.04.569-.04.319 0 .398.005.569.04a4.07 4.07 0 0 1 1.914.997c.117.109.398.457.488.602.034.057.095.177.132.267.105.241.195.346.374.43.14.068.286.082.503.045.343-.058.607-.053.943.016 1.144.23 2.14 1.173 2.581 2.437.385 1.108.276 2.267-.296 3.153-.097.15-.193.27-.333.419-.301.322-.301.722-.001 1.053.493.539.801 1.866.708 3.036-.062.772-.26 1.463-.533 1.854a2.096 2.096 0 0 1-.224.258.916.916 0 0 0-.194.25c-.054.109-.057.128-.057.293v.178l.148.29c.248.476.38.823.498 1.295.253 1.008.231 2.01-.059 2.581a.845.845 0 0 0-.044.098c0 .006.329.009.732.009h.73l.02-.074.036-.134c.019-.076.057-.3.088-.516.029-.217.029-1.016 0-1.258-.11-.875-.295-1.57-.597-2.226-.032-.074-.053-.138-.046-.141.008-.005.057-.074.108-.152.376-.569.607-1.284.724-2.228.031-.26.031-1.378 0-1.628-.083-.645-.182-1.082-.348-1.525a6.083 6.083 0 0 0-.329-.7l-.038-.064.131-.194c.402-.604.636-1.262.727-2.04a6.625 6.625 0 0 0-.024-1.358 5.512 5.512 0 0 0-.939-2.339 5.325 5.325 0 0 0-.95-1.02 8.097 8.097 0 0 1-.186-.152.692.692 0 0 1 .023-.208c.208-1.087.201-2.443-.017-3.503-.19-.924-.535-1.658-.98-2.082-.354-.338-.716-.482-1.15-.455-.996.059-1.8 1.205-2.116 3.01a6.805 6.805 0 0 0-.097.726c0 .036-.007.066-.015.066a.96.96 0 0 1-.149-.078A4.857 4.857 0 0 0 12 3.03c-.832 0-1.687.243-2.456.698a.958.958 0 0 1-.148.078c-.008 0-.015-.03-.015-.066a6.71 6.71 0 0 0-.097-.725C8.997 1.392 8.337.319 7.46.048a2.096 2.096 0 0 0-.585-.041Zm.293 1.402c.248.197.523.759.682 1.388.03.113.06.244.069.292.007.047.026.152.041.233.067.365.098.76.102 1.24l.002.475-.12.175-.118.178h-.278c-.324 0-.646.041-.954.124l-.238.06c-.033.007-.038-.003-.057-.144a8.438 8.438 0 0 1 .016-2.323c.124-.788.413-1.501.696-1.711.067-.05.079-.049.157.013zm9.825-.012c.17.126.358.46.498.888.28.854.36 2.028.212 3.145-.019.14-.024.151-.057.144l-.238-.06a3.693 3.693 0 0 0-.954-.124h-.278l-.119-.178-.119-.175.002-.474c.004-.669.066-1.19.214-1.772.157-.623.434-1.185.68-1.382.078-.062.09-.063.159-.012z"/></svg>',
    // Everything below was added from the SAME verified source Kryex's own
    // marketing site (kryex-labs-webapp) already crawled and ships today
    // (components/BrandIcons.tsx) — real, monochrome, currentColor brand
    // marks, not redrawn or approximated. OpenRouter, Qwen, Perplexity,
    // NVIDIA and Databricks aren't in that file (Kryex doesn't compare
    // against them on the marketing site) — those five were sourced
    // directly from Simple Icons (simpleicons.org), the same open, CC0
    // brand-icon set the marketing site itself draws its own OpenAI/
    // Anthropic/etc. marks from, confirmed live via cdn.simpleicons.org.
    'azure-openai': '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M22.379 23.343a1.62 1.62 0 0 0 1.536-2.14v.002L17.35 1.76A1.62 1.62 0 0 0 15.816.657H8.184A1.62 1.62 0 0 0 6.65 1.76L.086 21.204a1.62 1.62 0 0 0 1.536 2.139h4.741a1.62 1.62 0 0 0 1.535-1.103l.977-2.892 4.947 3.675c.28.208.618.32.966.32m-3.084-12.531 3.624 10.739a.54.54 0 0 1-.51.713v-.001h-.03a.54.54 0 0 1-.322-.106l-9.287-6.9h4.853m6.313 7.006c.116-.326.13-.694.007-1.058L9.79 1.76a1.722 1.722 0 0 0-.007-.02h6.034a.54.54 0 0 1 .512.366l6.562 19.445a.54.54 0 0 1-.338.684"/></svg>',
    openrouter: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.778 1.844v1.919q-.569-.026-1.138-.032-.708-.008-1.415.037c-1.93.126-4.023.728-6.149 2.237-2.911 2.066-2.731 1.95-4.14 2.75-.396.223-1.342.574-2.185.798-.841.225-1.753.333-1.751.333v4.229s.768.108 1.61.333c.842.224 1.789.575 2.185.799 1.41.798 1.228.683 4.14 2.75 2.126 1.509 4.22 2.11 6.148 2.236.88.058 1.716.041 2.555.005v1.918l7.222-4.168-7.222-4.17v2.176c-.86.038-1.611.065-2.278.021-1.364-.09-2.417-.357-3.979-1.465-2.244-1.593-2.866-2.027-3.68-2.508.889-.518 1.449-.906 3.822-2.59 1.56-1.109 2.614-1.377 3.978-1.466.667-.044 1.418-.017 2.278.02v2.176L24 6.014Z"/></svg>',
    meta: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z"/></svg>',
    deepseek: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45"/></svg>',
    moonshotai: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m1.053 16.91 9.538 2.55a21 20.981 0 0 0 .06 2.031l5.956 1.592a12 11.99 0 0 1-15.554-6.172m-1.02-5.79 11.352 3.035a21 20.981 0 0 0-.469 2.01l10.817 2.89a12 11.99 0 0 1-1.845 2.004L.658 15.918a12 11.99 0 0 1-.625-4.796m1.593-5.146L13.573 9.17a21 20.981 0 0 0-1.01 1.874l11.297 3.02a21 20.981 0 0 1-.67 2.362l-11.55-3.087L.125 10.26a12 11.99 0 0 1 1.499-4.285ZM6.067 1.58l11.285 3.016a21 20.981 0 0 0-1.688 1.719l7.824 2.091a21 20.981 0 0 1 .513 2.664L2.107 5.218a12 11.99 0 0 1 3.96-3.638M21.68 4.866 7.222 1.003A12 11.99 0 0 1 21.68 4.866"/></svg>',
    kimi: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.765.351C22.998.351 24 1.353 24 2.586S22.998 4.82 21.765 4.82h-1.974c-.15 0-.26-.12-.26-.26V2.586A2.237 2.237 0 0 1 21.765.35M9.41 13.388l8.447-8.377c.16-.16.07-.471-.14-.471h-4.55s-.1.02-.14.06l-9.099 9.029c-.14.14-.35.02-.35-.21V4.81c0-.15-.1-.27-.221-.27H.22c-.12 0-.22.12-.22.27v18.57c0 .15.1.27.22.27h3.137c.12 0 .22-.12.22-.27v-3.79c0-.08.03-.16.08-.21l2.826-2.796c.07-.07.16-.08.241-.03l7.546 5.551a8.9 8.9 0 0 0 4.018 1.493c.12.01.23-.11.23-.27V19.76c0-.14-.08-.25-.19-.26a5.8 5.8 0 0 1-2.355-.942l-6.533-4.73c-.14-.09-.15-.32-.03-.441"/></svg>',
    zai: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.606 1.806l-1.677 2.388c-0.258 0.374-0.697 0.606-1.161 0.606h-9.162V1.794C0.594 1.806 12.606 1.806 12.606 1.806zM24 1.806L9.6 22.206 0 22.206 14.4 1.806zM11.394 22.206l1.69-2.4c0.258-0.374 0.697-0.606 1.161-0.606h9.149v3.006H11.394z"/></svg>',
    huggingface: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.025 1.13c-5.77 0-10.449 4.647-10.449 10.378 0 1.112.178 2.181.503 3.185.064-.222.203-.444.416-.577a.96.96 0 0 1 .524-.15c.293 0 .584.124.84.284.278.173.48.408.71.694.226.282.458.611.684.951v-.014c.017-.324.106-.622.264-.874s.403-.487.762-.543c.3-.047.596.06.787.203s.31.313.4.467c.15.257.212.468.233.542.01.026.653 1.552 1.657 2.54.616.605 1.01 1.223 1.082 1.912.055.537-.096 1.059-.38 1.572.637.121 1.294.187 1.967.187.657 0 1.298-.063 1.921-.178-.287-.517-.44-1.041-.384-1.581.07-.69.465-1.307 1.081-1.913 1.004-.987 1.647-2.513 1.657-2.539.021-.074.083-.285.233-.542.09-.154.208-.323.4-.467a1.08 1.08 0 0 1 .787-.203c.359.056.604.29.762.543s.247.55.265.874v.015c.225-.34.457-.67.683-.952.23-.286.432-.52.71-.694.257-.16.547-.284.84-.285a.97.97 0 0 1 .524.151c.228.143.373.388.43.625l.006.04a10.3 10.3 0 0 0 .534-3.273c0-5.731-4.678-10.378-10.449-10.378M8.327 6.583a1.5 1.5 0 0 1 .713.174 1.487 1.487 0 0 1 .617 2.013c-.183.343-.762-.214-1.102-.094-.38.134-.532.914-.917.71a1.487 1.487 0 0 1 .69-2.803m7.486 0a1.487 1.487 0 0 1 .689 2.803c-.385.204-.536-.576-.916-.71-.34-.12-.92.437-1.103.094a1.487 1.487 0 0 1 .617-2.013 1.5 1.5 0 0 1 .713-.174m-10.68 1.55a.96.96 0 1 1 0 1.921.96.96 0 0 1 0-1.92m13.838 0a.96.96 0 1 1 0 1.92.96.96 0 0 1 0-1.92M8.489 11.458c.588.01 1.965 1.157 3.572 1.164 1.607-.007 2.984-1.155 3.572-1.164.196-.003.305.12.305.454 0 .886-.424 2.328-1.563 3.202-.22-.756-1.396-1.366-1.63-1.32q-.011.001-.02.006l-.044.026-.01.008-.03.024q-.018.017-.035.036l-.032.04a1 1 0 0 0-.058.09l-.014.025q-.049.088-.11.19a1 1 0 0 1-.083.116 1.2 1.2 0 0 1-.173.18q-.035.029-.075.058a1.3 1.3 0 0 1-.251-.243 1 1 0 0 1-.076-.107c-.124-.193-.177-.363-.337-.444-.034-.016-.104-.008-.2.022q-.094.03-.216.087-.06.028-.125.063l-.13.074q-.067.04-.136.086a3 3 0 0 0-.135.096 3 3 0 0 0-.26.219 2 2 0 0 0-.12.121 2 2 0 0 0-.106.128l-.002.002a2 2 0 0 0-.09.132l-.001.001a1.2 1.2 0 0 0-.105.212q-.013.036-.024.073c-1.139-.875-1.563-2.317-1.563-3.203 0-.334.109-.457.305-.454m.836 10.354c.824-1.19.766-2.082-.365-3.194-1.13-1.112-1.789-2.738-1.789-2.738s-.246-.945-.806-.858-.97 1.499.202 2.362c1.173.864-.233 1.45-.685.64-.45-.812-1.683-2.896-2.322-3.295s-1.089-.175-.938.647 2.822 2.813 2.562 3.244-1.176-.506-1.176-.506-2.866-2.567-3.49-1.898.473 1.23 2.037 2.16c1.564.932 1.686 1.178 1.464 1.53s-3.675-2.511-4-1.297c-.323 1.214 3.524 1.567 3.287 2.405-.238.839-2.71-1.587-3.216-.642-.506.946 3.49 2.056 3.522 2.064 1.29.33 4.568 1.028 5.713-.624m5.349 0c-.824-1.19-.766-2.082.365-3.194 1.13-1.112 1.789-2.738 1.789-2.738s.246-.945.806-.858.97 1.499-.202 2.362c-1.173.864.233 1.45.685.64.451-.812 1.683-2.896 2.322-3.295s1.089-.175.938.647-2.822 2.813-2.562 3.244 1.176-.506 1.176-.506 2.866-2.567 3.49-1.898-.473 1.23-2.037 2.16c-1.564.932-1.686 1.178-1.464 1.53s3.675-2.511 4-1.297c.323 1.214-3.524 1.567-3.287 2.405.238.839 2.71-1.587 3.216-.642.506.946-3.49 2.056-3.522 2.064-1.29.33-4.568 1.028-5.713-.624"/></svg>',
    xai: '<svg viewBox="0 0 727.27 778.68" fill="currentColor"><polygon transform="translate(-134,-113.32)" points="508.67 574.07 761.27 213.32 639.19 213.32 447.64 486.9"/><polygon transform="translate(-134,-113.32)" points="356.08 792 417.12 704.83 356.08 617.66 234 792"/><polygon transform="translate(-134,-113.32)" points="508.67 792 630.75 792 356.08 399.72 234 399.72"/><polygon transform="translate(-134,-113.32)" points="761.27 256.91 661.27 399.72 671.27 792 751.27 792"/></svg>',
    qwen: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M23.919 14.545 20.817 9.17l1.47-2.544a.56.56 0 0 0 0-.566l-1.633-2.83a.57.57 0 0 0-.49-.283h-6.207L12.487.402a.57.57 0 0 0-.49-.284H8.732a.56.56 0 0 0-.49.284L5.139 5.775h-2.94a.56.56 0 0 0-.49.284L.077 8.887a.56.56 0 0 0 0 .567L3.18 14.83l-1.47 2.545a.56.56 0 0 0 0 .566l1.634 2.83a.57.57 0 0 0 .49.283h6.205l1.47 2.545a.57.57 0 0 0 .49.284h3.266a.57.57 0 0 0 .49-.284l3.104-5.375h2.94a.57.57 0 0 0 .49-.283l1.634-2.828a.55.55 0 0 0-.004-.568M8.733.686l1.634 2.828-1.634 2.828H21.8L20.164 9.17H7.425L5.63 6.06Zm1.306 19.801-6.205-.002 1.634-2.83h3.265L2.201 6.344h3.267q3.182 5.517 6.367 11.032zm10.124-5.66L18.53 12l-6.532 11.315-1.634-2.83c2.129-3.673 4.25-7.351 6.373-11.028h3.592l3.102 5.374z"/></svg>',
    perplexity: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M22.3977 7.0896h-2.3106V.0676l-7.5094 6.3542V.1577h-1.1554v6.1966L4.4904 0v7.0896H1.6023v10.3976h2.8882V24l6.932-6.3591v6.2005h1.1554v-6.0469l6.9318 6.1807v-6.4879h2.8882V7.0896zm-3.4657-4.531v4.531h-5.355l5.355-4.531zm-13.2862.0676 4.8691 4.4634H5.6458V2.6262zM2.7576 16.332V8.245h7.8476l-6.1149 6.1147v1.9723H2.7576zm2.8882 5.0404v-3.8852h.0001v-2.6488l5.7763-5.7764v7.0111l-5.7764 5.2993zm12.7086.0248-5.7766-5.1509V9.0618l5.7766 5.7766v6.5588zm2.8882-5.0652h-1.733v-1.9723L13.3948 8.245h7.8478v8.087z"/></svg>',
    nvidia: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8.948 8.798v-1.43a6.7 6.7 0 0 1 .424-.018c3.922-.124 6.493 3.374 6.493 3.374s-2.774 3.851-5.75 3.851c-.398 0-.787-.062-1.158-.185v-4.346c1.528.185 1.837.857 2.747 2.385l2.04-1.714s-1.492-1.952-4-1.952a6.016 6.016 0 0 0-.796.035m0-4.735v2.138l.424-.027c5.45-.185 9.01 4.47 9.01 4.47s-4.08 4.964-8.33 4.964c-.37 0-.733-.035-1.095-.097v1.325c.3.035.61.062.91.062 3.957 0 6.82-2.023 9.593-4.408.459.371 2.34 1.263 2.73 1.652-2.633 2.208-8.772 3.984-12.253 3.984-.335 0-.653-.018-.971-.053v1.864H24V4.063zm0 10.326v1.131c-3.657-.654-4.673-4.46-4.673-4.46s1.758-1.944 4.673-2.262v1.237H8.94c-1.528-.186-2.73 1.245-2.73 1.245s.68 2.412 2.739 3.11M2.456 10.9s2.164-3.197 6.5-3.533V6.201C4.153 6.59 0 10.653 0 10.653s2.35 6.802 8.948 7.42v-1.237c-4.84-.6-6.492-5.936-6.492-5.936z"/></svg>',
    databricks: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M.95 14.184L12 20.403l9.919-5.55v2.21L12 22.662l-10.484-5.96-.565.308v.77L12 24l11.05-6.218v-4.317l-.515-.309L12 19.118l-9.867-5.653v-2.21L12 16.805l11.05-6.218V6.32l-.515-.308L12 11.974 2.647 6.681 12 1.388l7.76 4.368.668-.411v-.566L12 0 .95 6.27v.72L12 13.207l9.919-5.55v2.26L12 15.52 1.516 9.56l-.565.308Z"/></svg>',
    // Sourced from @lobehub/icons (MIT-licensed, npm), a component library
    // maintained specifically for AI/LLM provider brand marks — real user
    // instruction pointed at this exact source. Extracted programmatically
    // from each icon's monochrome "Mono" variant (its own currentColor
    // export, same convention this whole map already follows), not
    // hand-traced. Fixes the previous honest-but-incomplete state where
    // these four fell back to the generic glyph for lack of any verified
    // source; Cerebras/DeepInfra are new providers added alongside them.
    groq: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.036 2c-3.853-.035-7 3-7.036 6.781-.035 3.782 3.055 6.872 6.908 6.907h2.42v-2.566h-2.292c-2.407.028-4.38-1.866-4.408-4.23-.029-2.362 1.901-4.298 4.308-4.326h.1c2.407 0 4.358 1.915 4.365 4.278v6.305c0 2.342-1.944 4.25-4.323 4.279a4.375 4.375 0 01-3.033-1.252l-1.851 1.818A7 7 0 0012.029 22h.092c3.803-.056 6.858-3.083 6.879-6.816v-6.5C18.907 4.963 15.817 2 12.036 2z"/></svg>',
    together: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M23.197 4.503A6 6 0 0015 2.307a5.973 5.973 0 00-2.995 4.933l5.996.008v.515h-5.996c.039.937.298 1.87.8 2.74a6 6 0 1010.39-6z"/><path d="M.805 4.5A6 6 0 003 12.697a5.972 5.972 0 005.77.127L5.779 7.627l.446-.257 2.997 5.192A6 6 0 10.804 4.5z"/><path d="M12 23.894a6 6 0 005.999-6c0-2.13-1.1-3.996-2.775-5.06l-3.005 5.189-.444-.258 2.997-5.192A6 6 0 1012 23.894z"/></svg>',
    fireworks: '<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path clip-rule="evenodd" d="M14.8 5l-2.801 6.795L9.195 5H7.397l3.072 7.428a1.64 1.64 0 003.038.002L16.598 5H14.8zm1.196 10.352l5.124-5.244-.699-1.669-5.596 5.739a1.664 1.664 0 00-.343 1.807 1.642 1.642 0 001.516 1.012L16 17l8-.02-.699-1.669-7.303.041h-.002zM2.88 10.104l.699-1.669 5.596 5.739c.468.479.603 1.189.343 1.807a1.643 1.643 0 01-1.516 1.012l-8-.018-.002.002.699-1.669 7.303.042-5.122-5.246z"/></svg>',
    cohere: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4.776 14.962A3.775 3.775 0 001 18.738v.489a3.776 3.776 0 007.551 0v-.49a3.775 3.775 0 00-3.775-3.775z"/></svg>',
    cerebras: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.407 10.836a2.24 2.24 0 00-.51-.409 1.084 1.084 0 00-.544-.152c-.255 0-.483.047-.684.14a1.58 1.58 0 00-.84.912c-.074.203-.11.416-.11.631 0 .218.036.43.11.631a1.594 1.594 0 00.84.913c.2.093.43.14.684.14.216 0 .417-.046.602-.135.188-.09.35-.225.475-.392l.928 1.006c-.14.14-.3.261-.482.363a3.367 3.367 0 01-1.083.38c-.17.026-.317.04-.44.04a3.315 3.315 0 01-1.182-.21 2.825 2.825 0 01-.961-.597 2.816 2.816 0 01-.644-.929 2.987 2.987 0 01-.238-1.21c0-.444.08-.847.238-1.21.15-.35.368-.666.643-.929.278-.261.605-.464.962-.596a3.315 3.315 0 011.182-.21c.355 0 .712.068 1.072.204.361.138.685.36.944.649l-.962.97z"/></svg>',
    deepinfra: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.294 7.821A2.297 2.297 0 011 5.527a2.297 2.297 0 012.294-2.295A2.297 2.297 0 015.59 5.527 2.297 2.297 0 013.294 7.82zm0-3.688a1.396 1.396 0 000 2.79 1.396 1.396 0 000-2.79zM3.294 14.293A2.297 2.297 0 011 11.998a2.297 2.297 0 012.294-2.294 2.297 2.297 0 012.295 2.294 2.297 2.297 0 01-2.295 2.295zm0-3.688a1.395 1.395 0 000 2.788 1.395 1.395 0 100-2.788zM3.294 20.761A2.297 2.297 0 011 18.467a2.297 2.297 0 012.294-2.295 2.297 2.297 0 012.295 2.295 2.297 2.297 0 01-2.295 2.294zm0-3.688a1.396 1.396 0 000 2.79 1.396 1.396 0 000-2.79zM20.738 7.821a2.297 2.297 0 01-2.295-2.294 2.297 2.297 0 012.294-2.295 2.297 2.297 0 012.295 2.295 2.297 2.297 0 01-2.294 2.294zm0-3.688a1.396 1.396 0 101.395 1.395c0-.77-.626-1.395-1.395-1.395zM20.738 14.293a2.297 2.297 0 01-2.295-2.295 2.297 2.297 0 012.294-2.294 2.297 2.297 0 012.295 2.294 2.297 2.297 0 01-2.294 2.295zm0-3.688c-.769 0-1.395.625-1.395 1.393a1.396 1.396 0 002.79 0c0-.77-.626-1.393-1.395-1.393zM20.738 20.761a2.297 2.297 0 01-2.295-2.294 2.297 2.297 0 012.294-2.295 2.297 2.297 0 012.295 2.295 2.297 2.297 0 01-2.294 2.294zm0-3.688a1.396 1.396 0 101.395 1.395c0-.77-.626-1.395-1.395-1.395zM12.016 11.057a2.297 2.297 0 01-2.294-2.294 2.297 2.297 0 012.294-2.295 2.297 2.297 0 012.295 2.295 2.297 2.297 0 01-2.295 2.294zm0-3.688a1.396 1.396 0 101.395 1.395c0-.77-.625-1.395-1.395-1.395zM12.017 4.589a2.297 2.297 0 01-2.295-2.295A2.297 2.297 0 0112.017 0a2.297 2.297 0 012.294 2.294 2.297 2.297 0 01-2.294 2.295zm0-3.688a1.396 1.396 0 101.395 1.395c0-.77-.626-1.395-1.395-1.395zM12.017 17.529a2.297 2.297 0 01-2.295-2.295 2.297 2.297 0 012.295-2.294 2.297 2.297 0 012.294 2.294 2.297 2.297 0 01-2.294 2.295zm0-3.688a1.396 1.396 0 101.395 1.395c0-.77-.626-1.395-1.395-1.395zM12.016 24a2.297 2.297 0 01-2.294-2.295 2.297 2.297 0 012.294-2.294 2.297 2.297 0 012.295 2.294A2.297 2.297 0 0112.016 24zm0-3.688a1.396 1.396 0 101.395 1.395c0-.77-.625-1.395-1.395-1.395z"/><path d="M8.363 8.222a.742.742 0 01-.277-.053l-1.494-.596a.75.75 0 11.557-1.392l1.493.595a.75.75 0 01-.278 1.446h-.001zM8.363 14.566a.743.743 0 01-.277-.053l-1.494-.595a.75.75 0 11.557-1.393l1.493.596a.75.75 0 01-.278 1.445h-.001zM17.124 11.397a.741.741 0 01-.277-.054l-1.493-.595a.75.75 0 11.555-1.392l1.493.595a.75.75 0 01-.278 1.446zM17.124 5.05a.744.744 0 01-.277-.054L15.354 4.4a.75.75 0 01.555-1.392l1.493.596a.75.75 0 01-.278 1.445zM17.124 17.739a.743.743 0 01-.277-.053l-1.494-.596a.75.75 0 11.556-1.392l1.493.596a.75.75 0 01-.278 1.445zM6.91 17.966a.75.75 0 01-.279-1.445l1.494-.595a.749.749 0 11.556 1.392l-1.493.595a.743.743 0 01-.277.053H6.91zM6.91 11.66a.75.75 0 01-.279-1.446l1.494-.595a.75.75 0 01.556 1.392l-1.493.595a.743.743 0 01-.277.053H6.91zM6.91 5.033a.75.75 0 01-.279-1.446l1.494-.595a.75.75 0 01.556 1.392l-1.493.596a.744.744 0 01-.277.053H6.91zM8.363 21.364a.743.743 0 01-.277-.053l-1.494-.596a.75.75 0 01.555-1.392l1.494.595a.75.75 0 01-.278 1.446zM15.63 8.223a.75.75 0 01-.278-1.447l1.494-.595a.75.75 0 01.556 1.393l-1.494.595a.744.744 0 01-.276.054h-.002zM15.63 14.567a.75.75 0 01-.278-1.446l1.494-.596a.75.75 0 01.556 1.394l-1.494.595a.743.743 0 01-.276.053h-.002zM15.63 21.363a.749.749 0 01-.278-1.445l1.494-.595a.75.75 0 11.555 1.392l-1.494.595a.741.741 0 01-.277.053z"/></svg>',
    // Google Cloud's own mark (not a separate "Vertex AI" logo — Google
    // doesn't publish one distinct from the parent Cloud brand) — fetched
    // live from Simple Icons (simpleicons.org/icons/googlecloud, CC0), same
    // source and sourcing discipline as the rest of this map, fill swapped
    // to currentColor to match this file's own convention. Shared by both
    // Vertex entries: same Google Cloud project either way, just a
    // different model family served through it.
    'vertex-gemini': '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.19 2.38a9.344 9.344 0 0 0-9.234 6.893c.053-.02-.055.013 0 0-3.875 2.551-3.922 8.11-.247 10.941l.006-.007-.007.03a6.717 6.717 0 0 0 4.077 1.356h5.173l.03.03h5.192c6.687.053 9.376-8.605 3.835-12.35a9.365 9.365 0 0 0-2.821-4.552l-.043.043.006-.05A9.344 9.344 0 0 0 12.19 2.38zm-.358 4.146c1.244-.04 2.518.368 3.486 1.15a5.186 5.186 0 0 1 1.862 4.078v.518c3.53-.07 3.53 5.262 0 5.193h-5.193l-.008.009v-.04H6.785a2.59 2.59 0 0 1-1.067-.23h.001a2.597 2.597 0 1 1 3.437-3.437l3.013-3.012A6.747 6.747 0 0 0 8.11 8.24c.018-.01.04-.026.054-.023a5.186 5.186 0 0 1 3.67-1.69z"/></svg>',
    'vertex-anthropic': '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.19 2.38a9.344 9.344 0 0 0-9.234 6.893c.053-.02-.055.013 0 0-3.875 2.551-3.922 8.11-.247 10.941l.006-.007-.007.03a6.717 6.717 0 0 0 4.077 1.356h5.173l.03.03h5.192c6.687.053 9.376-8.605 3.835-12.35a9.365 9.365 0 0 0-2.821-4.552l-.043.043.006-.05A9.344 9.344 0 0 0 12.19 2.38zm-.358 4.146c1.244-.04 2.518.368 3.486 1.15a5.186 5.186 0 0 1 1.862 4.078v.518c3.53-.07 3.53 5.262 0 5.193h-5.193l-.008.009v-.04H6.785a2.59 2.59 0 0 1-1.067-.23h.001a2.597 2.597 0 1 1 3.437-3.437l3.013-3.012A6.747 6.747 0 0 0 8.11 8.24c.018-.01.04-.026.054-.023a5.186 5.186 0 0 1 3.67-1.69z"/></svg>',
  };
  // Generic fallback for a provider Kryex has no verified real mark for —
  // a plain glyph, deliberately not a guessed/approximated brand mark.
  const GENERIC_PROVIDER_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="18" height="6" rx="1.4"/><rect x="3" y="14" width="18" height="6" rx="1.4"/><circle cx="7" cy="7" r="0.9" fill="currentColor" stroke="none"/><circle cx="7" cy="17" r="0.9" fill="currentColor" stroke="none"/></svg>';
  function providerLogo(p) { return PROVIDER_LOGO_SVG[p] || GENERIC_PROVIDER_SVG; }
  // Kryex's own mark — real user-supplied asset (D:\Kryex_labs_logo\
  // KL_agent_logo.png, copied into prototype/assets/img/kryex-agent-
  // logo.png). A hand-traced SVG version of this mark was tried first and
  // confirmed WRONG against the user's own reference image (proportions,
  // the lower chevron shape, the diagonal accent all off) — no accurate
  // vector source exists, so per explicit instruction this uses the real
  // raster image directly rather than an approximated vector. Shown for
  // Kryex-managed models specifically: those are billed/routed through
  // Kryex's own gateway, not the user's own key, so the mark should say
  // "Kryex", not the underlying model family — the row's own subtitle
  // text still names the real provider underneath.
  const KRYEX_LOGO_IMG = '<img src="assets/img/kryex-agent-logo.png" alt="Kryex" loading="lazy">';

  /* ── Per-model vendor mark (aggregators only: OpenRouter, Bedrock) ──────
     Real user report: an aggregator credential (OpenRouter's 430+ models,
     or Bedrock's cross-vendor catalog) showed the SAME provider mark
     (OpenRouter's own, or a generic one) on every single row regardless
     of which underlying company actually made that model — misleading,
     since the row right next to it might be an OpenAI model and another a
     Gemini model. The real id string itself carries that fact: OpenRouter
     ids are "vendor/model" (e.g. "openai/gpt-5", "google/gemini-2.5-pro"),
     Bedrock ids are "vendor.model" (e.g. "anthropic.claude-3-5-sonnet...").
     Only maps to a mark this app already has REAL, verified SVG for
     (see PROVIDER_LOGO_SVG above) — every other vendor namespace falls
     back to the plain generic glyph, same "never fabricate a brand mark"
     rule as providerLogo() itself. */
  const VENDOR_LOGO_MAP = {
    anthropic: 'anthropic', openai: 'openai', google: 'gemini',
    mistralai: 'mistral', mistral: 'mistral', amazon: 'bedrock',
    'meta-llama': 'meta', meta: 'meta', deepseek: 'deepseek',
    'x-ai': 'xai', qwen: 'qwen', moonshotai: 'moonshotai', kimi: 'kimi',
    'z-ai': 'zai', huggingface: 'huggingface', perplexity: 'perplexity',
    nvidia: 'nvidia', databricks: 'databricks', microsoft: 'azure-openai',
    openrouter: 'openrouter', groq: 'groq', together: 'together', 'together-ai': 'together',
    fireworks: 'fireworks', 'fireworks-ai': 'fireworks', cohere: 'cohere', cerebras: 'cerebras',
    deepinfra: 'deepinfra', xai: 'xai',
  };
  // Friendly display names for the vendor-filter dropdown — only used as a
  // label, never as a substitute for the real id. Namespaces with no entry
  // here just get their raw text title-cased.
  const VENDOR_DISPLAY_NAME = {
    anthropic: 'Anthropic', openai: 'OpenAI', google: 'Google', mistralai: 'Mistral AI',
    mistral: 'Mistral', amazon: 'Amazon', 'meta-llama': 'Meta', meta: 'Meta',
    deepseek: 'DeepSeek', 'x-ai': 'xAI', qwen: 'Qwen', moonshotai: 'Moonshot AI',
    'z-ai': 'Z.ai', cohere: 'Cohere', perplexity: 'Perplexity', nvidia: 'NVIDIA',
    microsoft: 'Microsoft', ai21: 'AI21', databricks: 'Databricks', huggingface: 'Hugging Face',
    liquid: 'Liquid AI', inflection: 'Inflection', openrouter: 'OpenRouter',
    groq: 'Groq', together: 'Together AI', 'together-ai': 'Together AI',
    fireworks: 'Fireworks AI', 'fireworks-ai': 'Fireworks AI', cerebras: 'Cerebras',
    deepinfra: 'DeepInfra', xai: 'xAI',
  };
  function vendorNamespace(id) {
    const s = String(id || '');
    const slash = s.indexOf('/');
    if (slash > 0) return s.slice(0, slash).toLowerCase();
    const dot = s.indexOf('.');
    if (dot > 0 && dot <= 16) return s.slice(0, dot).toLowerCase();
    return '';
  }
  // Real, confirmed live incident: OpenRouter's real catalog reports some
  // vendor namespaces with a leading "~" (e.g. "~anthropic/…", a variant/
  // alias tier — the literal character is genuinely part of the id
  // OpenRouter returns, not a Kryex bug in extracting it). VENDOR_LOGO_MAP
  // and VENDOR_DISPLAY_NAME are keyed by the plain vendor name, so an
  // un-normalized "~anthropic" never matched "anthropic" — every row (and
  // the filter dropdown) silently fell back to the generic glyph/raw text
  // instead of the real logo. Stripped here, once, at lookup time — the
  // raw namespace (tilde included) is still what's used for the actual
  // filter matching below, so filtering behavior itself is unchanged.
  function normalizeVendorKey(ns) {
    return String(ns || '').replace(/^~+/, '');
  }
  function vendorDisplayName(ns) {
    const key = normalizeVendorKey(ns);
    return VENDOR_DISPLAY_NAME[key] || (key ? key.charAt(0).toUpperCase() + key.slice(1) : 'Other');
  }
  // Single shared lookup for "does this vendor namespace have a real,
  // verified logo" — used by BOTH the discovery row mark and the vendor-
  // filter popover, so the two can never drift out of sync with each
  // other again.
  function vendorLogoFor(ns) {
    const key = VENDOR_LOGO_MAP[normalizeVendorKey(ns)];
    return key ? PROVIDER_LOGO_SVG[key] : null;
  }
  // The real per-row mark: prefer the vendor inferred from the model's OWN
  // id (correct for aggregators); fall back to the credential's own
  // provider mark for everything else (unchanged behavior for
  // non-aggregator providers, whose ids never carry a vendor namespace).
  function discoveryRowLogo(creds, d) {
    return vendorLogoFor(vendorNamespace(d.id)) || providerLogo(creds.provider);
  }
  // Real user report: a model added through an aggregator (OpenRouter
  // historically had to be configured under the generic "OpenAI (or
  // compatible)" provider before it got its own entry — plenty of already-
  // saved models still carry provider:"openai" for that reason) showed
  // OpenAI's own logo on EVERY row regardless of what the model actually
  // was — a DeepSeek model, a Qwen model, all showing the same OpenAI
  // swirl. The real model_id already carries the real vendor namespace
  // ("deepseek/deepseek-v4-flash-vision-exp", "qwen/qwen3-coder-...") —
  // same "vendor/model" shape the discovery list already reads correctly
  // (see discoveryRowLogo above). Reuses that exact same lookup for the
  // SAVED list too, so the two can't drift apart: a real DeepSeek model
  // shows DeepSeek's logo, a real OpenAI one (e.g. openai/gpt-oss-20b, a
  // genuine OpenAI model routed through an aggregator) correctly still
  // shows OpenAI's — never a blanket "whichever provider you configured"
  // guess. Falls back to the credential's own provider mark exactly like
  // discovery does, for a plain single-vendor model_id with no namespace.
  function savedRowLogo(m) {
    return vendorLogoFor(vendorNamespace(m.model_id || '')) || providerLogo(m.provider);
  }

  /* ═══ Data layer ══════════════════════════════════════════════════════ */

  /* ── Prototype simulation — identical shapes to the backend ─────────── */
  const LS_KEY = 'kryexProtoModels';
  function simLoad() {
    try { const d = JSON.parse(localStorage.getItem(LS_KEY)); if (d && d.models) return d; } catch {}
    const seed = {
      models: [
        { id: 'kryex-gemini-flash-lite', label: 'Kryex · Gemini 3.1 Flash Lite', provider: 'gemini',  model_id: 'gemini-3.1-flash-lite', kryex_managed: true, context_window: 1000000 },
        { id: 'kryex-laguna-xs',         label: 'Kryex · Poolside Laguna XS 2.1', provider: 'openai', model_id: 'laguna-xs-2.1',          kryex_managed: true, context_window: 128000 },
        { id: 'kryex-mistral-7b',        label: 'Kryex · Mistral 7B',            provider: 'mistral', model_id: 'open-mistral-7b',        kryex_managed: true, context_window: 32000 },
        { id: 'kryex-mistral-small',     label: 'Kryex · Mistral Small',         provider: 'mistral', model_id: 'mistral-small-latest',   kryex_managed: true, context_window: 128000 },
        { id: 'kryex-claude-opus-45',    label: 'Kryex · Claude Opus 4.5',       provider: 'anthropic', model_id: 'claude-opus-4-5',      kryex_managed: true, context_window: 200000 },
        { id: 'own-claude-opus-48', label: 'claude-opus-4-8', provider: 'anthropic',    model_id: 'claude-opus-4-8', api_key: MASK, base_url: '', api_version: '', extra_headers: {}, context_window: 200000 },
        { id: 'own-gpt-52',         label: 'gpt-5.2',         provider: 'azure-openai', model_id: 'gpt-5.2',         api_key: MASK, base_url: 'https://your-resource.openai.azure.com', api_version: '2024-06-01', extra_headers: {}, context_window: 200000 },
        // Real, observed live: a model saved under provider:"openai" back
        // when OpenRouter had to be configured under the generic "OpenAI
        // (or compatible)" entry — its real model_id still carries the
        // real vendor namespace. Kept as a permanent fixture so
        // savedRowLogo's per-model logo inference (see its own comment)
        // can't silently regress back to showing OpenAI's logo for every
        // row regardless of what the model actually is.
        { id: 'own-deepseek-flash', label: 'DeepSeek: DeepSeek V4 Flash Vision Exp', provider: 'openai', model_id: 'deepseek/deepseek-v4-flash-vision-exp:free', api_key: MASK, base_url: 'https://openrouter.ai/api/v1', extra_headers: {}, context_window: 128000 },
      ],
      active_code_id: 'own-claude-opus-48',
      active_ask_id:  'own-gpt-52',
    };
    localStorage.setItem(LS_KEY, JSON.stringify(seed));
    return seed;
  }
  function simStore(d) { localStorage.setItem(LS_KEY, JSON.stringify(d)); }
  const wait = (ms) => new Promise(r => setTimeout(r, ms));

  const SIM_DISCOVERY = {
    'anthropic': [
      { id: 'claude-opus-4-8', label: 'claude-opus-4-8', context_window: 200000, extra: 'most capable' },
      { id: 'claude-fable-5',  label: 'claude-fable-5',  context_window: 200000, extra: 'frontier' },
      { id: 'claude-sonnet-5', label: 'claude-sonnet-5', context_window: 200000, extra: 'balanced' },
      { id: 'claude-haiku-4-5', label: 'claude-haiku-4-5', context_window: 200000, extra: 'fastest' },
    ],
    'azure-openai': [
      { id: 'gpt-5.2', label: 'gpt-5.2', context_window: 200000, extra: 'deployment' },
      { id: 'gpt-4.1', label: 'gpt-4.1', context_window: 128000, extra: 'deployment' },
      { id: 'o4-mini', label: 'o4-mini', context_window: 200000, extra: 'deployment' },
    ],
    'openai': [
      { id: 'gpt-5.2',   label: 'gpt-5.2',   context_window: 200000 },
      { id: 'gpt-5-mini', label: 'gpt-5-mini', context_window: 200000 },
      { id: 'o4-mini',   label: 'o4-mini',   context_window: 200000 },
      { id: 'gpt-4.1',   label: 'gpt-4.1',   context_window: 128000 },
    ],
    'mistral': [
      { id: 'mistral-large-latest',  label: 'mistral-large-latest',  context_window: 128000 },
      { id: 'mistral-medium-latest', label: 'mistral-medium-latest', context_window: 128000 },
      { id: 'codestral-latest',      label: 'codestral-latest',      context_window: 256000, extra: 'code' },
      { id: 'ministral-8b-latest',   label: 'ministral-8b-latest',   context_window: 128000 },
    ],
    'gemini': [
      { id: 'gemini-3.1-pro',        label: 'gemini-3.1-pro',        context_window: 2000000 },
      { id: 'gemini-3.1-flash',      label: 'gemini-3.1-flash',      context_window: 1000000 },
      { id: 'gemini-3.1-flash-lite', label: 'gemini-3.1-flash-lite', context_window: 1000000 },
    ],
    'ollama': [
      { id: 'llama3.3:70b',      label: 'llama3.3:70b',      context_window: null, free: true, extra: '70B · Q4_K_M · 42 GB' },
      { id: 'qwen2.5-coder:32b', label: 'qwen2.5-coder:32b', context_window: null, free: true, extra: '32B · Q4_K_M · 19 GB' },
      { id: 'deepseek-r1:14b',   label: 'deepseek-r1:14b',   context_window: null, free: true, extra: '14B · Q4_K_M · 9 GB' },
    ],
    'lmstudio': [
      { id: 'qwen2.5-coder-14b-instruct', label: 'qwen2.5-coder-14b-instruct', context_window: null, free: true, extra: 'local' },
    ],
    'bedrock': [
      { id: 'anthropic.claude-opus-4-8-v1:0',  label: 'Claude Opus 4.8 (Bedrock)',  context_window: 200000 },
      { id: 'anthropic.claude-sonnet-5-v1:0',  label: 'Claude Sonnet 5 (Bedrock)',  context_window: 200000 },
      { id: 'meta.llama3-3-70b-instruct-v1:0', label: 'Llama 3.3 70B (Bedrock)',    context_window: 128000 },
    ],
    // Prototype-only fixture, same purpose as every other SIM_DISCOVERY
    // entry — exercises the real cross-vendor UI locally without a real
    // OpenRouter key. Spans several real namespace prefixes on purpose so
    // the vendor filter/per-row logo work has more than one vendor to
    // actually filter between.
    'openrouter': [
      { id: 'openai/gpt-5.2',                label: 'GPT-5.2',                 context_window: 400000 },
      { id: 'anthropic/claude-opus-4-8',     label: 'Claude Opus 4.8',         context_window: 200000 },
      { id: 'google/gemini-3.1-pro',         label: 'Gemini 3.1 Pro',          context_window: 2000000 },
      { id: 'mistralai/mistral-large-2411',  label: 'Mistral Large',           context_window: 128000 },
      { id: 'meta-llama/llama-3.3-70b',      label: 'Llama 3.3 70B',           context_window: 128000, free: true },
      { id: 'deepseek/deepseek-r1',          label: 'DeepSeek R1',             context_window: 128000, free: true },
      { id: 'x-ai/grok-4',                   label: 'Grok 4',                  context_window: 256000 },
      { id: 'qwen/qwen3-max',                label: 'Qwen3 Max',               context_window: 256000 },
      { id: 'moonshotai/kimi-k2',            label: 'Kimi K2',                 context_window: 128000 },
      // Real, observed live: OpenRouter's actual catalog reports some
      // listings under a "~"-prefixed vendor namespace (an alias/variant
      // tier) — kept as a permanent fixture case so the normalizeVendorKey
      // fix (see vendorDisplayName/vendorLogoFor) can't silently regress.
      { id: '~anthropic/claude-opus-4-8',    label: 'Claude Opus 4.8 (alt)',    context_window: 200000 },
    ],
  };

  /* ── Unified API — host RPC or simulation ────────────────────────────── */
  async function apiList() {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/models/list', {}); return body; }
    return simLoad();
  }
  async function apiSave(model, cloneFrom) {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/models/save', { model, clone_from: cloneFrom || '' }); return body; }
    await wait(150);
    const d = simLoad();
    // Mirror the backend's clone_from resolution: a masked secret sent for
    // a model that ISN'T an update (e.g. "add selected" from discovery
    // while another entry's key was open for edit) must resolve against
    // that source model's real saved secret — never save the mask string
    // itself as a literal credential.
    const secretSourceId = (model.id && d.models.some(m => m.id === model.id)) ? model.id : (cloneFrom || '');
    const source = secretSourceId ? d.models.find(m => m.id === secretSourceId) : null;
    if (source) {
      if (model.api_key === MASK) model.api_key = source.api_key || '';
      if (model.aws_secret_access_key === MASK) model.aws_secret_access_key = source.aws_secret_access_key || '';
      if (model.aws_session_token === MASK) model.aws_session_token = source.aws_session_token || '';
    }
    if (model.id && d.models.some(m => m.id === model.id)) {
      d.models = d.models.map(m => m.id === model.id ? { ...m, ...model } : m);
    } else {
      const id = (model.label || model.model_id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
        + '-' + Math.random().toString(36).slice(2, 6);
      d.models.push({ ...model, id, context_window: model.context_window || 128000 });
      if (!d.active_code_id) d.active_code_id = id;
    }
    simStore(d);
    return { ok: true };
  }
  async function apiDelete(id) {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/models/delete', { id }); return body; }
    await wait(120);
    const d = simLoad();
    d.models = d.models.filter(m => m.id !== id);
    if (d.active_code_id === id) d.active_code_id = d.models.find(m => !m.kryex_managed)?.id || d.models[0]?.id || null;
    if (d.active_ask_id === id)  d.active_ask_id  = d.active_code_id;
    simStore(d);
    return { ok: true };
  }
  async function apiSetActive(id, convId) {
    if (HAS_HOST) {
      // The conversation the pick was made in, so the backend records it on
      // that conversation's own lock (not just the app-wide default).
      const { body } = await window.__rpc('POST', '/models/set-active', {
        tab: 'code', id, conv_id: convId || window.__kryexCurrentConvId?.() || null,
      });
      return body;
    }
    const d = simLoad(); d.active_code_id = id; simStore(d);
    return { ok: true };
  }
  async function apiTest(model) {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/models/test', { id: model.id || '', model }); return body; }
    await wait(900);
    const p = PROVIDERS[model.provider] || {};
    if (p.aws) {
      if (!model.aws_access_key_id || !model.aws_secret_access_key || !model.aws_region)
        return { ok: false, error: 'AWS Access Key ID, Secret Access Key and Region are required' };
    } else if (p.key && !model.api_key) {
      return { ok: false, error: 'API Key is required' };
    }
    if (!model.model_id) return { ok: false, error: 'Model ID is required' };
    return { ok: true, latency_ms: 400 + Math.round(Math.random() * 700) };
  }
  async function apiDiscover(q) {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/models/discover', q); return body; }
    await wait(700);
    const p = PROVIDERS[q.provider] || {};
    if (p.key && !q.api_key) return { ok: false, error: 'Add your API key first — discovery queries the provider’s own model list.' };
    return { ok: true, models: SIM_DISCOVERY[q.provider] || [] };
  }

  /* ═══ Shared state ════════════════════════════════════════════════════ */
  let db = { models: [], active_code_id: null };

  async function refresh() {
    // Read the models version BEFORE the list: this list is then at least as new as that
    // version, so the 3 s poll below reloads on any bump that lands after it. (The poll used
    // to take its first reading as the baseline, so a change pushed between the boot load and
    // that first tick was never shown until something else reloaded the list.)
    if (HAS_HOST) {
      try {
        const { body } = await window.__rpc('POST', '/models/version', {});
        if (typeof body?.version === 'number') _modelsVersion = body.version;
      } catch {}
    }
    try { db = await apiList() || db; } catch (e) { console.warn('[models] list failed', e); return; }
    window.__kryexModels = db.models;   // stream.js reads this for the ctx meter
    renderPicker();
    if (sectionVisible()) renderSection();
    // Real backend signal (kryex_account._gateway_sync_in_progress, see
    // http_server.py's /models/list), not a fabricated timer — a sync just
    // started (fire-and-forget) at the moment this /models/list call was
    // made, so THIS response usually can't have caught it finishing yet.
    // Poll a few times, short interval, only while it's actually reported
    // in-flight, so the picker's spinner (see renderPicker) reflects real
    // activity around sign-in / an org policy change, not guesswork — and
    // stops itself the moment the real sync completes, bounded so a wedged
    // backend flag can never poll forever.
    if (db.kryex_models_refreshing) _pollGatewayRefresh();
  }
  window.__kryexReloadModels = refresh;

  let _gatewayPollTries = 0;
  function _pollGatewayRefresh() {
    if (_gatewayPollTries >= 8) { _gatewayPollTries = 0; return; }   // ~12s ceiling, never infinite
    _gatewayPollTries++;
    setTimeout(async () => {
      try {
        const next = await apiList();
        if (next) {
          db = next;
          window.__kryexModels = db.models;
          renderPicker();
          if (sectionVisible()) renderSection();
        }
        if (db.kryex_models_refreshing) _pollGatewayRefresh();
        else _gatewayPollTries = 0;
      } catch { _gatewayPollTries = 0; }
    }, 1500);
  }

  const ctxLabel = (n) => !n ? '' : n >= 1000000 ? `${(n / 1000000).toFixed(n % 1000000 ? 1 : 0)}M ctx` : `${Math.round(n / 1000)}k ctx`;

  // "Still finding limit" state, for the picker's hover tooltip only — deliberately
  // small/quiet per the product decision, not a big claim. Derived from the SAME
  // fields _resolve_context_window already sends (context_window_source, calibration)
  // — see http_server.py's _models_list_payload — mirroring the exact uncharted/
  // exploring/charted vocabulary _model_knowledge() uses server-side, computed here
  // client-side from data already shipped rather than needing a new endpoint.
  function ctxTooltipLine(m) {
    const win = m.context_window;
    if (!win) return '';
    const src = m.context_window_source;
    const calib = m.calibration;
    if (src === 'user') return `${ctxLabel(win)} · custom`;
    if (src === 'calibrated' && calib) {
      return calib.observed_min_failure
        ? ctxLabel(win)                              // a real cliff was measured — confident
        : `${ctxLabel(win)}+ · still finding limit`;  // grown past default, ceiling not hit yet
    }
    return `${ctxLabel(win)} · still finding limit`;  // static/default/family — no real usage yet
  }

  /* ═══ Composer picker (#model-menu) ═══════════════════════════════════ */
  let _pickerQuery = '';
  // Make `id` the model of the ACTIVE conversation (and the app-wide default for new ones). This is what
  // clicking a row in the picker does; the quota card's "Keep going with" buttons call it too.
  async function switchModelTo(id, opts = {}) {
    // Per-conversation, not global: this picker sets the ACTIVE conv's own
    // model (cv.modelId, sent explicitly with its next /code/chat call —
    // see stream.js runTurn), never a single shared value every open
    // session would otherwise read. apiSetActive still updates the
    // app-wide DEFAULT (what a brand-new, never-run conv starts from) —
    // that's a separate, narrower concern from "what model is THIS
    // conversation using right now".
    const cv = window.__kryexConvStore?.active();
    // A switch while the current model's prompt cache is still alive costs more: ask first (model-switch-cost.js).
    // Only for the person's own picks (opts.confirmCost: the picker, the command palette).
    if (opts.confirmCost && cv && window.__kryexModelSwitchCost) {
      const info = window.__kryexModelSwitchCost.check(cv, cv.modelId || shownModel()?.id, id, db.models);
      if (info && !(await window.__kryexModelSwitchCost.confirm(info))) return false;
    }
    // _modelPickedAt: the person chose this for THIS conversation; a history
    // load that lands a moment later must not put the old lock back (seen
    // live 2026-10-15: picked a model, the conversation's history loaded,
    // the old model came back while the chip still showed the new one).
    if (cv) { cv.modelId = id; cv._modelPickedAt = Date.now(); }
    try {
      const res = await apiSetActive(id, cv?.convId);
      if (res && res.ok === false) { console.warn('[models] set-active rejected —', res.error); return false; }
      db.active_code_id = id;
      syncChip();
      renderPicker();
      return true;
    } catch (e) { console.warn('[models] set-active failed', e); return false; }
  }
  window.__kryexSwitchModel = switchModelTo;
  // The model's mark exactly as the picker shows it (Kryex's own for a Kryex-served model, the
  // underlying vendor's otherwise) — the usage-limit sheet's "Keep going with" rows use it.
  window.__kryexModelMarkHtml = (id) => {
    const m = (db.models || []).find((x) => x.id === id);
    if (!m || m.kryex_managed) return `<span class="model-mark model-mark-img">${KRYEX_LOGO_IMG}</span>`;
    return `<span class="model-mark">${savedRowLogo(m)}</span>`;
  };
  // This install's id for a Kryex gateway model key ('' when it isn't synced yet).
  window.__kryexLocalIdForKey = (key) => ((db.models || []).find((x) => x.kryex_managed && x.model_id === key) || {}).id || '';
  window.__kryexOpenModelPicker = () => { $('#model-chip')?.click(); };
  // What the report dialog attaches (no keys, no endpoints): the label, provider and whether it is a Kryex-served model.
  window.__kryexActiveModelInfo = () => {
    const m = (db.models || []).find((x) => x.id === db.active_code_id);
    return m ? { id: m.id, label: m.label || m.model_id || '', provider: m.provider || '', model_id: m.model_id || '', managed: !!m.kryex_managed } : null;
  };
  function renderPicker() {
    const menu = $('#model-menu');
    if (!menu) return;
    const q = _pickerQuery.trim().toLowerCase();
    const matches = (m) => !q ||
      (m.label || m.model_id || m.id || '').toLowerCase().includes(q) ||
      provName(m.provider).toLowerCase().includes(q);
    const managed = db.models.filter(m => m.kryex_managed && matches(m));
    const own     = db.models.filter(m => !m.kryex_managed && matches(m));
    // Own models are unselectable (not just rejected after the fact) when
    // the org has switched local models off — same signal /models/list
    // already carries for Settings -> Models, applied here too so a locked
    // model doesn't look pickable and then silently fail to switch.
    const locked = db.local_models_enabled === false;
    const shownId = shownModel()?.id || '';
    const row = (m) => {
      const dis = locked && !m.kryex_managed;
      const cap = inputsFor(m);
      // Provider now lives ONLY in the hover tooltip (data-tip-provider),
      // not on the row itself — matches the reference layout, and a single-
      // line row is naturally more compact (no separate .sub line to pad
      // for), which is also what closed most of the "rows feel far apart"
      // gap on its own rather than needing padding hacks on top of it.
      // The org-disabled reason isn't just dropped, though — it moves into
      // the tooltip too (data-tip-disabled) so that real signal survives.
      // Real user instruction: this picker had no logo at all, plain text
      // only. Same real per-model inference already proven on the
      // Settings → Models list (savedRowLogo) — Kryex's own mark for a
      // managed entry, the real underlying model's vendor mark otherwise
      // (never just "whichever provider field it's saved under" — see
      // savedRowLogo's own comment on why that used to be misleading).
      // Deliberately small: this is a single-line, space-constrained row
      // that already carries a name, a Free badge, and a checkmark.
      return `
      <button class="pop-item${m.id === shownId ? ' selected' : ''}${dis ? ' disabled' : ''}"
              data-model-id="${esc(m.id)}" data-tip-provider="${esc(provName(m.provider))}"
              data-tip-inputs="${esc(inputsLabel(cap))}" data-tip-ctx="${esc(ctxTooltipLine(m))}"
              data-tip-thinking="${esc(thinkingLabel(m))}"
              ${dis ? 'data-tip-disabled="Disabled by your organization" disabled title="Disabled by your organization"' : ''}>
        <span class="model-mark${m.kryex_managed ? ' model-mark-img' : ''}">${m.kryex_managed ? KRYEX_LOGO_IMG : savedRowLogo(m)}</span>
        <span class="model-name">${esc(m.label || m.model_id || m.id)}</span>
        ${m.shows_thinking ? `<svg class="ico ico-xs mm-think-mark" aria-label="${THINK_YES}"><title>${THINK_YES}</title><use href="#i-bulb"/></svg>` : ''}
        ${m.kryex_managed ? '<span class="mm-badge-free">Free</span>' : ''}
        <svg class="ico ico-sm check"><use href="#i-check"/></svg>
      </button>`;
    };
    const spinner = db.kryex_models_refreshing
      ? `<span class="mm-picker-spinner" title="Syncing Kryex models…"></span>` : '';
    menu.innerHTML = `
      <div class="mm-picker-search-wrap">
        <svg class="ico ico-xs"><use href="#i-search"/></svg>
        <input type="text" class="mm-picker-search" id="mm-picker-search" placeholder="Search models" value="${esc(_pickerQuery)}" autocomplete="off">
      </div>
      <div class="pop-scroll">
        ${managed.length ? `<div class="pop-section">Kryex models${spinner}</div>` + managed.map(row).join('') : ''}
        ${own.length ? `<div class="pop-section">My models</div>` + own.map(row).join('') : ''}
        ${!managed.length && !own.length ? `<div class="mm-empty-mini">${q ? 'No matching models' : 'No models yet'}</div>` : ''}
      </div>
      ${effortRowHtml()}
      <hr class="hr" style="margin:4px 0">
      <button class="pop-item" id="mm-manage"><svg class="ico ico-sm"><use href="#i-toggles"/></svg> Manage models…</button>`;
    bindEffortRow(menu);

    $$('#model-menu .pop-item[data-model-id]:not([disabled])').forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.dataset.modelId;
      $$('.popover').forEach(p => p.classList.remove('open'));
      _hidePickerTip();
      await switchModelTo(id, { confirmCost: true });
    }));
    $$('#model-menu .pop-item[data-model-id]').forEach(btn => {
      btn.addEventListener('mouseenter', () => _showPickerTip(btn));
      // Deferred, not instant — see _scheduleHidePickerTip's own comment:
      // moving from the row into the tip itself (to click "View full
      // details") crosses this boundary first, and shouldn't kill the tip
      // on the way.
      btn.addEventListener('mouseleave', _scheduleHidePickerTip);
    });
    $('#mm-manage')?.addEventListener('click', (e) => {
      e.stopPropagation();
      $$('.popover').forEach(p => p.classList.remove('open'));
      _hidePickerTip();
      window.__kryexOpenSettings?.('models');
    });
    const searchEl = $('#mm-picker-search');
    if (searchEl) {
      // Re-render on every keystroke narrows the row set; caret position
      // would otherwise jump to the end on every render, so restore it —
      // small thing, but a search box that fights your cursor feels broken.
      searchEl.addEventListener('input', () => {
        _pickerQuery = searchEl.value;
        const pos = searchEl.selectionStart;
        renderPicker();
        const again = $('#mm-picker-search');
        if (again) { again.focus(); again.setSelectionRange(pos, pos); }
      });
      searchEl.addEventListener('click', (e) => e.stopPropagation());
    }
    syncChip();
    // Real bug class already hit once today in a different popover
    // (context-breakdown): anchorPopover positions this menu ONCE, sized
    // to whatever it measured at that moment. The search box can change
    // the row count — and so the popover's real height — after that
    // initial anchor, with nothing re-measuring; a query that narrows the
    // list then gets cleared back to the full set could grow the popover
    // past where it was originally clamped to fit. Re-anchor on every
    // render (search keystroke, model switch, initial open) using the
    // SAME trigger/opts prototype.js used to open this menu in the first
    // place — cheap (no network, just layout math) and only ever improves
    // correctness, so it's applied unconditionally rather than only when
    // a resize is suspected.
    requestAnimationFrame(() => {
      const trigger = $('#model-chip');
      if (trigger && menu.classList.contains('open')) {
        window.__kryexAnchorPopover?.(trigger, menu, { align: 'left' });
      }
    });
  }

  /* ── Hover tooltip — Model / Provider / Inputs / Context, deliberately
     NOT a "Reasoning" row (every current model reasons to some degree and
     this app never surfaces thinking tokens anywhere, so that row would be
     noise, not signal — explicit product decision, not an oversight). A
     single shared floating element, positioned next to whichever row is
     hovered, reusing the same anchor math style the rest of the popovers
     already use rather than inventing new positioning logic. */
  function _pickerTipEl() {
    let el = $('#mm-picker-tip');
    if (!el) {
      el = document.createElement('div');
      el.id = 'mm-picker-tip';
      el.className = 'mm-picker-tip';
      document.body.appendChild(el);
    }
    return el;
  }
  function _showPickerTip(btn) {
    const el = _pickerTipEl();
    _cancelHidePickerTip();
    const name = btn.querySelector('.model-name')?.textContent || '';
    const provider = btn.dataset.tipProvider || '';
    const inputs = btn.dataset.tipInputs || 'text';
    const ctx = btn.dataset.tipCtx || '';
    const disabledReason = btn.dataset.tipDisabled || '';
    el.dataset.modelId = btn.dataset.modelId || '';
    el.innerHTML = `
      <div class="mm-tip-name">${esc(name)}</div>
      <div class="mm-tip-row"><span>Provider</span><b>${esc(provider)}</b></div>
      <div class="mm-tip-row"><span>Inputs</span><b>${esc(inputs)}</b></div>
      ${btn.dataset.tipThinking ? `<div class="mm-tip-row"><span>Thinking</span><b>${esc(btn.dataset.tipThinking)}</b></div>` : ''}
      ${ctx ? `<div class="mm-tip-row"><span>Context</span><b>${esc(ctx)}</b></div>` : ''}
      ${disabledReason ? `<div class="mm-tip-row mm-tip-warn"><span>Status</span><b>${esc(disabledReason)}</b></div>` : ''}
      <button class="mm-tip-open" type="button">View full details <svg class="ico ico-xs"><use href="#i-chevron-right"/></svg></button>`;
    const r = btn.getBoundingClientRect();
    el.style.display = 'block';
    const tipW = el.offsetWidth || 200;
    const vw = window.innerWidth;
    // Prefer the right side (matches the reference layout); flip to the
    // left if there isn't room, same "never render off-screen" discipline
    // the context-breakdown popover's own reposition fix uses.
    const left = (r.right + 10 + tipW <= vw) ? r.right + 10 : Math.max(8, r.left - tipW - 10);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(Math.min(r.top, window.innerHeight - el.offsetHeight - 8))}px`;
  }
  function _hidePickerTip() {
    _cancelHidePickerTip();
    const el = $('#mm-picker-tip');
    if (el) el.style.display = 'none';
  }
  // The "View full details" button (added below) makes this tooltip
  // genuinely interactive for the first time — it used to be pointer-
  // events:none, pure decoration, hidden the instant the mouse left the
  // row. A real button needs the mouse to actually travel INTO the tip to
  // click it, so hiding can no longer be instant on the row's mouseleave;
  // it's deferred a beat and cancelled if the cursor lands on the tip
  // itself (or back on the row) before that beat is up — the standard
  // "hoverable tooltip" pattern.
  let _tipHideTimer = null;
  function _scheduleHidePickerTip() {
    _cancelHidePickerTip();
    _tipHideTimer = setTimeout(_hidePickerTip, 180);
  }
  function _cancelHidePickerTip() {
    if (_tipHideTimer) { clearTimeout(_tipHideTimer); _tipHideTimer = null; }
  }
  // The tooltip is a standalone floating element (outside .popover, needs
  // to render above it), so it doesn't get cleaned up for free by
  // prototype.js's generic "close every .popover" handlers (outside click,
  // resize, another chip opening) — hook the same triggers here too.
  // Hiding an already-hidden tooltip is a harmless no-op.
  document.addEventListener('click', _hidePickerTip);
  window.addEventListener('resize', _hidePickerTip);
  window.addEventListener('blur', _hidePickerTip);
  // Bound once — the tip element itself persists across shows/hides (see
  // _pickerTipEl), so this never needs re-binding per render.
  _pickerTipEl().addEventListener('mouseenter', _cancelHidePickerTip);
  _pickerTipEl().addEventListener('mouseleave', _scheduleHidePickerTip);
  _pickerTipEl().addEventListener('click', (e) => {
    if (!e.target.closest('.mm-tip-open')) return;
    const modelId = _pickerTipEl().dataset.modelId;
    const m = db.models.find(x => x.id === modelId);
    if (!m) return;
    $$('.popover').forEach(p => p.classList.remove('open'));
    _hidePickerTip();
    window.__kryexOpenSettings?.('models');
    view = { mode: 'detail', model: m };
    renderDetail();
  });

  function syncChip() {
    const chip = $('#model-chip');
    if (!chip) return;
    // The ACTIVE conversation's own locked/chosen model wins over the
    // app-wide default whenever it has one — this is what makes switching
    // sessions show the RIGHT model instead of whatever was last picked
    // anywhere in the app (see conv-store.js's cv.modelId).
    const active = shownModel();
    const nameEl = chip.querySelector('.model-name');
    const label = active ? (active.label || active.model_id || active.id) : 'No model';
    if (nameEl) nameEl.textContent = label;
    // Real user instruction: the chip showed no logo at all, even though
    // the picker's own rows do — same real per-model inference (Kryex's
    // mark for a managed model, the real underlying vendor mark
    // otherwise), applied to whichever model is actually active right
    // now. Empty (no icon) when there's no active model at all, same as
    // the picker's own empty state.
    const markEl = chip.querySelector('.model-mark');
    if (markEl) {
      markEl.className = 'model-mark' + (active?.kryex_managed ? ' model-mark-img' : '');
      markEl.innerHTML = active ? (active.kryex_managed ? KRYEX_LOGO_IMG : savedRowLogo(active)) : '';
    }
    chip.dataset.modelId = active?.id || '';
    // Same hover-card treatment as the other composer chips (context,
    // permission mode) now — this one had NONE at all before. `data-tip-js`
    // is required, not optional: .model-chip has its own `overflow: hidden`
    // (for the name's ellipsis truncation), which would silently clip the
    // plain shell.css ::after the same way .mode-chip's shimmer-clip did.
    // Effort level next to the name ("Opus 5.5 · High"), only for models that have one.
    const effEl = chip.querySelector('.model-effort');
    const shown = effortShown(active);
    if (effEl) {
      effEl.textContent = shown ? EFFORT_LABEL[shown] : '';
      effEl.hidden = !shown;
    }
    if (shown) chip.dataset.effort = shown; else delete chip.dataset.effort;
    const effTip = shown ? ` Effort: ${EFFORT_LABEL[shown]}${EFFORT_COST[shown] ? ` — ${EFFORT_COST[shown]}` : ''}.` : '';
    const fb = fallbackInfo(active);
    chip.classList.toggle('model-chip-fallback', !!fb);
    chip.setAttribute('data-tip', `Model — ${label}.${effTip}${fb ? ` ${fb.text}` : ''} Click to switch models, change effort, or view usage details.`);
    if (fb && !_fallbackNoted.has(fb.key)) {
      // Said once, quietly: the remembered model is gone/disabled, so this
      // falls back exactly the way the next turn will (shownModel).
      _fallbackNoted.add(fb.key);
      window.__kryexToast?.(fb.text, { level: 'info', duration: 5000 });
    }
    chip.setAttribute('data-tip-pos', 'top');
    chip.setAttribute('data-tip-js', '1');
    if (shown === 'max' || shown === 'xhigh') chip.setAttribute('data-tip-warn', '1'); else chip.removeAttribute('data-tip-warn');
    window.__kryexUpdateCtxWindow?.();
    // Anything else on screen that shows the model (the Home screen's model
    // pill reads this chip) re-renders when what the chip shows changed —
    // an admin push (models version bump), a local add/edit/delete, an
    // effort pick, or the selected model being removed/disabled.
    const sig = `${active?.id || ''}|${label}|${shown || ''}`;
    if (sig !== _chipSig) {
      _chipSig = sig;
      window.dispatchEvent(new CustomEvent('kryex:model-chip-changed', {
        detail: { id: active?.id || '', label, effort: shown || '' } }));
    }
  }
  var _chipSig = null;   // var: syncChip may run before this line is reached
  var _fallbackNoted = new Set();
  // When the remembered model (this conversation's, else the global last-used
  // one) can't be used any more -- removed, disabled, access taken away --
  // the chip falls back like the composer does; this says so. null when the
  // remembered model is the one shown, or the list hasn't loaded yet.
  function fallbackInfo(active) {
    if (!db.models || !db.models.length) return null;
    const cv = window.__kryexConvStore?.active();
    const wanted = cv?.modelId || db.active_code_id || (db.restore_active || {}).active_code_id || '';
    if (!wanted || wanted === active?.id) return null;
    const known = db.models.find(m => m.id === wanted);
    const name = known ? (known.label || known.model_id || known.id) : ((db.revoked_managed || {})[wanted] || '');
    const why = known && known.enabled === false ? 'is turned off' : "isn't available any more";
    const text = `${name ? `“${name}”` : 'Your last model'} ${why}${active ? ` — using ${active.label || active.model_id || active.id}` : ' — pick a model'}.`;
    return { key: `${cv?.convId || ''}|${wanted}|${active?.id || ''}`, text };
  }
  // The model the chip shows — the same resolution the backend uses for the
  // turn (code_agent._active_model_for_code): this conversation's own model
  // if it still exists and is enabled, else the app default if that one
  // does, else nothing ("No model"). So when an admin removes or disables
  // the selected model, the chip (and the Home pill) fall back exactly the
  // way the next turn will.
  function shownModel() {
    const usable = (id) => id ? db.models.find(m => m.id === id && m.enabled !== false) || null : null;
    const cv = window.__kryexConvStore?.active();
    return usable(cv?.modelId) || usable(db.active_code_id);
  }

  /* ═══ Effort — the picker's "Effort" row + flyout, and the chip label ══════
     What a model offers comes from the backend (/models/list → m.effort =
     {levels, default, allowed?, reason?}, already narrowed to this provider
     route, the levels an admin allows and anything the provider has refused); no
     `effort` = the row is hidden and nothing is ever sent. The choice is
     remembered per model; a turn sends it via __kryexEffortFor (stream.js). */
  const EFFORT_LS_KEY = 'kryexEffortByModel';
  const EFFORT_LABEL = { off: 'Off', on: 'On', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra', max: 'Max' };
  const EFFORT_RANK  = { off: 0, low: 1, on: 2, medium: 2, high: 3, xhigh: 4, max: 5 };
  const EFFORT_COST  = { xhigh: 'about 2× what Medium uses', max: '3× or more what Medium uses' };
  const EFFORT_BADGE = { xhigh: '≈2× usage', max: '3×+ usage' };
  let _effortOpen = false;
  // The last-used Effort per model (global: what a new session gets) and per
  // conversation. The backend keeps both (model_prefs.json, sent with
  // /models/list as effort_by_model / conv_effort) -- it used to live only in
  // localStorage, per model, so a relaunch or reopening a conversation could
  // come back on a different level. localStorage stays as the instant copy
  // for the moment before the first /models/list answer lands.
  const CONV_EFFORT_LS_KEY = 'kryexEffortByConv';
  function lsMap(key) {
    try { const m = JSON.parse(localStorage.getItem(key) || '{}'); return (m && typeof m === 'object') ? m : {}; }
    catch { return {}; }
  }
  function effortMap() {
    return { ...lsMap(EFFORT_LS_KEY), ...(db.effort_by_model || {}) };
  }
  function convEffortMap(convId) {
    if (!convId) return {};
    return { ...(lsMap(CONV_EFFORT_LS_KEY)[convId] || {}), ...((db.conv_effort || {})[convId] || {}) };
  }
  function saveEffort(modelId, level, convId) {
    convId = convId === undefined ? (window.__kryexConvStore?.active()?.convId || window.__kryexCurrentConvId?.() || '') : convId;
    const m = lsMap(EFFORT_LS_KEY);
    m[modelId] = level;
    try { localStorage.setItem(EFFORT_LS_KEY, JSON.stringify(m)); } catch {}
    db.effort_by_model = { ...(db.effort_by_model || {}), [modelId]: level };
    if (convId) {
      const all = lsMap(CONV_EFFORT_LS_KEY);
      all[convId] = { ...(all[convId] || {}), [modelId]: level };
      const keys = Object.keys(all);
      if (keys.length > 500) keys.slice(0, keys.length - 500).forEach(k => delete all[k]);
      try { localStorage.setItem(CONV_EFFORT_LS_KEY, JSON.stringify(all)); } catch {}
      db.conv_effort = { ...(db.conv_effort || {}), [convId]: { ...((db.conv_effort || {})[convId] || {}), [modelId]: level } };
    }
    if (HAS_HOST) {
      window.__rpc('POST', '/models/set-effort', { id: modelId, level, conv_id: convId || null })
        .catch((e) => console.warn('[models] set-effort failed', e));
    }
  }
  function effectiveModel() {
    return shownModel();
  }
  const effortAllowed = (spec, lvl) => spec.levels.includes(lvl) && (!Array.isArray(spec.allowed) || spec.allowed.includes(lvl));
  // The level this turn sends for model `id`: what the person picked, if this model still
  // offers it; '' otherwise (the backend then uses the model's own default, capped).
  // This conversation's own pick for model `id` wins (an existing session
  // reopens on the level it was using), then the global last-used one.
  function effortFor(id, convId) {
    const m = db.models.find(x => x.id === id);
    const spec = m?.effort;
    if (!spec || !Array.isArray(spec.levels)) return '';
    convId = convId === undefined ? (window.__kryexConvStore?.active()?.convId || '') : convId;
    const own = convEffortMap(convId)[id];
    if (own && effortAllowed(spec, own)) return own;
    const lvl = effortMap()[id];
    return lvl && effortAllowed(spec, lvl) ? lvl : '';
  }
  window.__kryexEffortFor = (id, convId) => effortFor(id, convId);
  // Live admin changes: the backend bumps a counter when the org's settings or the Kryex
  // model list change (pushed from the server). Poll it every 3s while visible — a local,
  // free call — and reload the model list only when it moved, so the Effort row, the locks
  // and the chip follow an admin's change without reopening anything.
  var _modelsVersion = null;   // var: refresh() may set it before this line runs
  if (HAS_HOST) {
    setInterval(async () => {
      if (document.hidden) return;
      try {
        const { body } = await window.__rpc('POST', '/models/version', {});
        const v = body?.version;
        if (typeof v !== 'number') return;
        if (_modelsVersion !== null && v !== _modelsVersion) await refresh();
        _modelsVersion = v;
      } catch {}
    }, 3000);
  }
  // What the chip/row show: the pick, else the model's default (lowered to a cap if one applies).
  function effortShown(m) {
    const spec = m?.effort;
    if (!spec || !Array.isArray(spec.levels) || !spec.levels.length) return '';
    const picked = effortFor(m.id);
    if (picked) return picked;
    if (effortAllowed(spec, spec.default)) return spec.default;
    const ok = spec.levels.filter(l => effortAllowed(spec, l));
    return ok.length ? ok[ok.length - 1] : spec.levels[0];
  }
  function effortRowHtml() {
    const m = effectiveModel();
    const spec = m?.effort;
    if (!spec || !Array.isArray(spec.levels) || !spec.levels.length) return '';
    const toggle = spec.levels.length === 2 && spec.levels.includes('on');
    const cur = effortShown(m);
    const head = toggle
      ? 'Let the model think before it answers. Thinking takes longer and uses your limits faster.'
      : 'Higher effort means more thorough responses, but takes longer and uses your limits faster.';
    // Medium is the balanced choice wherever a model offers it (its own default otherwise).
    const recommended = toggle ? '' : (spec.levels.includes('medium') ? 'medium' : spec.default);
    const rows = spec.levels.map((lvl) => {
      const locked = !effortAllowed(spec, lvl);
      const badges = [
        (lvl === recommended && !locked) ? '<span class="badge badge-accent mm-eff-badge">Recommended</span>' : '',
        EFFORT_BADGE[lvl] ? `<span class="badge badge-warn mm-eff-badge"><svg class="ico ico-xs"><use href="#i-alert"/></svg>${EFFORT_BADGE[lvl]}</span>` : '',
      ].join('');
      return `<button class="mm-eff-item${lvl === cur ? ' selected' : ''}${locked ? ' locked' : ''}" data-effort="${lvl}"
                      role="menuitemradio" aria-checked="${lvl === cur}" ${locked ? 'disabled aria-disabled="true"' : ''}>
          <span class="mm-eff-name">${EFFORT_LABEL[lvl] || esc(lvl)}</span>${badges}
          ${locked ? '<svg class="ico ico-xs mm-eff-lock"><use href="#i-lock"/></svg>'
                   : '<svg class="ico ico-sm mm-eff-check"><use href="#i-check"/></svg>'}
        </button>`;
    }).join('');
    let foot = '';
    const ok = spec.levels.filter(l => effortAllowed(spec, l));
    if (ok.length < spec.levels.length) {
      const list = ok.map(l => EFFORT_LABEL[l] || l);
      const which = list.length === 1 ? `only ${list[0]}` : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
      foot = spec.reason === 'free'
        ? `Kryex's free plan allows ${which} on this model. Add your own API key in Settings → Models for higher levels.`
        : spec.reason === 'model'
          ? `This model allows ${which} — set by your admin.`
          : `Your organization allows ${which}.`;
    }
    return `
      <hr class="hr" style="margin:4px 0">
      <div class="pop-item-parent mm-eff-parent${_effortOpen ? ' open' : ''}">
        <button class="pop-item mm-eff-row" id="mm-effort-row" aria-haspopup="menu" aria-expanded="${_effortOpen}">
          <svg class="ico ico-sm"><use href="#i-gauge"/></svg>
          <span class="mm-eff-label">${toggle ? 'Thinking' : 'Effort'}</span>
          <span class="mm-eff-cur${cur === 'max' || cur === 'xhigh' ? ' hot' : ''}">${EFFORT_LABEL[cur] || ''}</span>
          <svg class="ico ico-xs pop-caret"><use href="#i-chevron-right"/></svg>
        </button>
        <div class="pop-submenu mm-eff-menu" role="menu" aria-label="${toggle ? 'Thinking' : 'Effort'}">
          <div class="mm-eff-head">${head}</div>
          ${rows}
          ${foot ? `<div class="mm-eff-foot"><svg class="ico ico-xs"><use href="#i-lock"/></svg><span>${esc(foot)}</span></div>` : ''}
        </div>
      </div>`;
  }
  // Keep the flyout on screen: it opens to the right and grows upward (the picker sits at
  // the bottom-left of the composer); flip left / downward when there isn't room.
  function placeEffortMenu(parent) {
    const fly = parent?.querySelector('.mm-eff-menu');
    if (!fly) return;
    parent.classList.remove('flip-x', 'flip-y');
    requestAnimationFrame(() => {
      const r = fly.getBoundingClientRect();
      if (!r.width) return;
      if (r.right > window.innerWidth - 8) parent.classList.add('flip-x');
      if (r.top < 8) parent.classList.add('flip-y');
    });
  }
  function bindEffortRow(menu) {
    const parent = menu.querySelector('.mm-eff-parent');
    if (!menu.classList.contains('open')) _effortOpen = false;
    if (!parent) return;
    const row = parent.querySelector('#mm-effort-row');
    parent.addEventListener('mouseenter', () => { _hidePickerTip(); placeEffortMenu(parent); });
    parent.addEventListener('mouseleave', () => {
      if (_effortOpen) { _effortOpen = false; parent.classList.remove('open'); row?.setAttribute('aria-expanded', 'false'); }
    });
    row?.addEventListener('click', (e) => {
      e.stopPropagation();
      _effortOpen = !_effortOpen;
      parent.classList.toggle('open', _effortOpen);
      row.setAttribute('aria-expanded', String(_effortOpen));
      if (_effortOpen) { placeEffortMenu(parent); parent.querySelector('.mm-eff-item.selected, .mm-eff-item:not([disabled])')?.focus(); }
    });
    parent.querySelectorAll('.mm-eff-item:not([disabled])').forEach(btn => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const m = effectiveModel();
      if (!m) return;
      const prev = effortShown(m);
      const lvl = btn.dataset.effort;
      saveEffort(m.id, lvl);      // global last-used + this conversation's own
      _effortOpen = false;
      $$('.popover').forEach(p => p.classList.remove('open'));
      _hidePickerTip();
      renderPicker();
      if ((lvl === 'max' || lvl === 'xhigh') && EFFORT_RANK[prev] < EFFORT_RANK[lvl]) {
        window.__kryexToast?.(
          `${EFFORT_LABEL[lvl]} effort: deeper reasoning, slower replies. Each turn can use ${EFFORT_COST[lvl]}, so your limits (or your provider bill) run down faster.`,
          { level: 'warn', duration: 7000 });
      }
    }));
    // Arrow keys move between levels while the flyout has focus; Escape is global.
    parent.querySelector('.mm-eff-menu')?.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const items = [...parent.querySelectorAll('.mm-eff-item:not([disabled])')];
      const i = items.indexOf(document.activeElement);
      const next = items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length];
      next?.focus();
      e.preventDefault();
    });
    if (_effortOpen) placeEffortMenu(parent);
  }
  // Called by stream.js's activate() right after switching the visible
  // conversation — same idea as permissions.js's __kryexSyncModeChip.
  // renderPicker() already ends with its own syncChip() call.
  window.__kryexSyncModelChipForConv = () => { renderPicker(); };
  // Command palette: the active model's effort levels (same rules as the
  // picker's Effort row) and a setter that does what clicking a level does.
  window.__kryexEffortOptions = () => {
    const m = effectiveModel();
    const spec = m?.effort;
    if (!spec || !Array.isArray(spec.levels) || !spec.levels.length) return null;
    const toggle = spec.levels.length === 2 && spec.levels.includes('on');
    return {
      model: m.label || m.model_id || m.id, kind: toggle ? 'Thinking' : 'Effort', current: effortShown(m),
      levels: spec.levels.map(l => ({ id: l, label: EFFORT_LABEL[l] || l, locked: !effortAllowed(spec, l) })),
    };
  };
  window.__kryexSetEffort = (lvl) => {
    const m = effectiveModel();
    const spec = m?.effort;
    if (!m || !spec || !effortAllowed(spec, lvl)) return false;
    const prev = effortShown(m);
    saveEffort(m.id, lvl);
    renderPicker();
    if ((lvl === 'max' || lvl === 'xhigh') && EFFORT_RANK[prev] < EFFORT_RANK[lvl]) {
      window.__kryexToast?.(
        `${EFFORT_LABEL[lvl]} effort: deeper reasoning, slower replies. Each turn can use ${EFFORT_COST[lvl]}, so your limits (or your provider bill) run down faster.`,
        { level: 'warn', duration: 7000 });
    }
    return true;
  };

  /* ═══ Settings → Models section ═══════════════════════════════════════ */
  const content = () => $('#settings-content');
  const sectionVisible = () => window.__kryexCurrentSettingsSection?.() === 'models' && content();

  let view = { mode: 'list' };   // {mode:'list'} | {mode:'form', model?, discovered?, checked?} | {mode:'detail', model}

  window.addEventListener('kryex:settings-section-shown', (e) => {
    if (e.detail?.section !== 'models') return;
    view = { mode: 'list' };
    renderSection();
  });

  function renderSection() {
    if (view.mode === 'form') renderForm();
    else if (view.mode === 'detail') renderDetail();
    else renderList();
  }
  // #settings-content is shared by every settings section (Appearance,
  // Account, etc.), so the Models page's own premium color tokens (see
  // components.css) are scoped to a `.mm-scope` wrapper — plain CSS
  // custom-property shadowing, same technique already used for
  // .tcode/.approval-body elsewhere in the app. Re-wraps whatever was
  // just written to `c.innerHTML` rather than touching each render
  // function's own (large, easy to break) template literal. Because
  // `c.innerHTML` is fully REPLACED on every render — Models' own
  // re-render, or switching to a different section entirely — `.mm-scope`
  // only ever exists in the DOM while Models is actually the visible
  // section; nothing to clean up, nothing that can leak into another
  // section's styling.
  function scopeModels(c) { if (c) c.innerHTML = `<div class="mm-scope">${c.innerHTML}</div>`; }

  /* ── Troubleshooting popover — real user request: "a clean catalog of
     what error a user might get here and how to handle it", not a wall of
     docs, just the ones people actually hit. Every entry below is a REAL,
     confirmed incident from this exact app (the OpenRouter/OpenAI mix-up,
     the Azure OpenAI vs. AI Foundry mismatch, discovery's duplicate-
     looking names, the Mistral rate-limit investigation) — nothing
     invented or hypothetical. Same shared popover pattern as every other
     info bubble in the app (capabilities.js's cap-info-pop): one
     lazily-created `.popover`, anchored to whichever trigger was clicked,
     closed by the app's existing click-outside handler. Explicitly given
     the `mm-scope` class itself (not just appended inside one) so it
     picks up the Models page's fixed dark palette even though it renders
     at the body level, outside the `.mm-scope` wrapper that gets replaced
     on every re-render. */
  function modelsHelpInfoHtml() {
    const item = (q, a) => `<div class="mm-help-item"><div class="mm-help-q">${q}</div><div class="mm-help-a">${a}</div></div>`;
    return `<div class="mm-help-head">Common setup issues</div>` + [
      item(
        '&ldquo;Incorrect API key provided&rdquo; from OpenAI — even though the key is genuinely valid',
        'The key is for a different service (OpenRouter, Groq, a proxy…) but it was entered under &ldquo;OpenAI (or compatible)&rdquo; without changing the endpoint, so it went to real OpenAI by default. <b>Fix:</b> if it&rsquo;s OpenRouter, pick the dedicated OpenRouter entry — its endpoint is already correct. Otherwise set the Endpoint URL field to match the service you&rsquo;re actually using.'),
      item(
        'Azure: &ldquo;Access denied due to invalid subscription key or wrong API endpoint&rdquo;',
        'Common cause: the deployment is a non-OpenAI model (Claude, Llama, Mistral, …) from Azure AI Foundry&rsquo;s catalog — those speak that model&rsquo;s own native API, not the Azure OpenAI chat-completions API this provider option builds. <b>Fix:</b> configure it under that model&rsquo;s own provider instead (e.g. Anthropic), using the same endpoint URL and key.'),
      item(
        'Two rows in &ldquo;Search models&rdquo; look identical',
        'A provider&rsquo;s own display name isn&rsquo;t always unique — several real, different model IDs can share one. <b>Fix:</b> the bold monospace text is the real ID that actually gets used; check that, not the smaller label underneath.'),
      item(
        'Repeated rate-limit errors from the same provider',
        'Kryex reads the provider&rsquo;s own Retry-After signal and waits the right amount automatically before retrying. If it keeps happening often, that&rsquo;s a sign your plan&rsquo;s real quota is the actual limit, not a Kryex issue.'),
      item(
        'A field says it&rsquo;s required and won&rsquo;t let you save',
        'Some providers genuinely have no working default for that field (Azure OpenAI&rsquo;s endpoint, AWS&rsquo;s access keys) — it&rsquo;s not optional for that specific provider. Fill it in with the value from that provider&rsquo;s own dashboard.'),
    ].join('') + `
      <div class="mm-help-head">Worth checking, generally</div>
      <ul class="mm-help-tips">
        <li>"Model not found" — model IDs get renamed/retired; re-check the exact ID in the provider's own dashboard.</li>
        <li>A pasted key still rejected — a stray space or newline from copy-paste is a common cause; re-paste and trim it.</li>
        <li>Ollama / LM Studio times out — the local server has to already be running before you test or save.</li>
      </ul>`;
  }
  function ensureModelsHelpPopover() {
    let pop = $('#mm-help-pop');
    if (pop) return pop;
    pop = document.createElement('div');
    pop.className = 'popover mm-help-pop mm-scope';
    pop.id = 'mm-help-pop';
    document.body.appendChild(pop);
    return pop;
  }
  function helpBtnHtml() {
    return `<button type="button" class="btn btn-icon btn-sm" id="mm-help-btn" title="Troubleshooting — common setup issues" aria-label="Troubleshooting">
      <svg class="ico ico-sm"><use href="#i-help"/></svg>
    </button>`;
  }
  function bindHelpButton(c) {
    const btn = $('#mm-help-btn', c);
    if (!btn) return;
    const pop = ensureModelsHelpPopover();
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const wasOpen = pop.classList.contains('open');
      $$('.popover').forEach(p => p.classList.remove('open'));
      if (wasOpen) return;
      pop.innerHTML = modelsHelpInfoHtml();
      pop.classList.add('open');
      requestAnimationFrame(() => window.__kryexAnchorPopover?.(btn, pop, { align: 'right', preferBelow: true }));
    });
  }

  /* ── Provider picker — real user instruction: replace the plain <select>
     with a real popup (search + Popular/Other groups + real logos),
     matching a reference "Connect provider" pattern the user supplied.
     Lazily built once, reused for every open — same convention as
     ensureModelsHelpPopover. Lives at the body level (own scrim, own
     z-index bump, same technique as #mm-help-pop) so it always renders
     above the settings sheet regardless of which page opened it. */
  let _pickerOnSelect = null;
  function ensureProviderPicker() {
    let scrim = $('#mm-provider-picker-scrim');
    if (scrim) return scrim;
    scrim = document.createElement('div');
    scrim.className = 'mm-pm-scrim mm-scope';
    scrim.id = 'mm-provider-picker-scrim';
    scrim.innerHTML = `
      <div class="mm-pm-modal" role="dialog" aria-label="Connect provider">
        <div class="mm-pm-head">
          <h3>Connect provider</h3>
          <button type="button" class="btn btn-icon btn-sm" id="mm-pm-close" aria-label="Close"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
        </div>
        <div class="mm-pm-search-wrap">
          <svg class="ico ico-sm"><use href="#i-search"/></svg>
          <input type="text" class="mm-pm-search" id="mm-pm-search" placeholder="Search providers" autocomplete="off">
        </div>
        <div class="mm-pm-list" id="mm-pm-list"></div>
      </div>`;
    document.body.appendChild(scrim);
    scrim.addEventListener('click', (e) => { if (e.target === scrim) closeProviderPicker(); });
    $('#mm-pm-close', scrim).addEventListener('click', closeProviderPicker);
    $('#mm-pm-search', scrim).addEventListener('input', (e) => renderProviderPickerList(e.target.value));
    return scrim;
  }
  function closeProviderPicker() {
    $('#mm-provider-picker-scrim')?.classList.remove('open');
    _pickerOnSelect = null;
  }
  function providerPickerRowHtml(p) {
    const P2 = PROVIDERS[p];
    return `
      <button type="button" class="mm-pm-row" data-provider="${p}" data-text="${esc(P2.name.toLowerCase())}">
        <span class="mm-pm-row-mark">${providerLogo(p)}</span>
        <span class="mm-pm-row-info">
          <span class="mm-pm-row-name">${esc(P2.name)}</span>
          ${P2.hint ? `<span class="mm-pm-row-desc">${esc(P2.hint)}</span>` : ''}
        </span>
      </button>`;
  }
  function renderProviderPickerList(query) {
    const list = $('#mm-pm-list'); if (!list) return;
    const q = (query || '').trim().toLowerCase();
    const popular = PROVIDER_ORDER.filter(p => PROVIDERS[p].popular);
    const other   = PROVIDER_ORDER.filter(p => !PROVIDERS[p].popular);
    const section = (label, ids) => {
      const rows = ids.map(providerPickerRowHtml).join('');
      return rows ? `<div class="mm-pm-section-label">${label}</div>${rows}` : '';
    };
    list.innerHTML = section('Popular', popular) + section('Other', other);
    if (q) {
      let anyVisible = false;
      $$('.mm-pm-row', list).forEach(row => {
        const match = row.dataset.text.includes(q);
        row.style.display = match ? '' : 'none';
        if (match) anyVisible = true;
      });
      $$('.mm-pm-section-label', list).forEach(lbl => {
        let n = lbl.nextElementSibling, hasVisible = false;
        while (n && !n.classList.contains('mm-pm-section-label')) { if (n.style.display !== 'none') hasVisible = true; n = n.nextElementSibling; }
        lbl.style.display = hasVisible ? '' : 'none';
      });
      if (!anyVisible) list.insertAdjacentHTML('beforeend', `<div class="mm-pm-empty">No providers match "${esc(query)}".</div>`);
    }
    $$('.mm-pm-row', list).forEach(row => row.addEventListener('click', () => {
      const p = row.dataset.provider;
      const onSelect = _pickerOnSelect;
      closeProviderPicker();
      onSelect?.(p);
    }));
  }
  function openProviderPicker(onSelect, currentProvider) {
    const scrim = ensureProviderPicker();
    _pickerOnSelect = onSelect;
    $('#mm-pm-search', scrim).value = '';
    renderProviderPickerList('');
    scrim.classList.add('open');
    requestAnimationFrame(() => {
      $('#mm-pm-search', scrim)?.focus();
      $(`.mm-pm-row[data-provider="${currentProvider}"]`, scrim)?.scrollIntoView({ block: 'nearest' });
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#mm-provider-picker-scrim')?.classList.contains('open')) closeProviderPicker();
  });

  /* ── Vendor-filter picker — real user instruction: the discovery list's
     "which company" filter (see renderDiscovery's own comment on why it
     exists — a single credential like OpenRouter or Bedrock fronts many
     real companies) used a native <select>, which read as dated next to
     everything else on this page. This is deliberately a small anchored
     popover, NOT a full page like the provider connect picker — it's a
     filter on an already-open list, not a destination. Real per-vendor
     logos reuse the exact same VENDOR_LOGO_MAP already proven for the
     discovery rows themselves — never a second, separate lookup. */
  function vendorFilterLogo(v) {
    return vendorLogoFor(v) || GENERIC_PROVIDER_SVG;
  }
  function ensureVendorFilterPopover() {
    let pop = $('#mm-disc-vendor-pop');
    if (pop) return pop;
    pop = document.createElement('div');
    pop.className = 'popover mm-vf-pop mm-scope';
    pop.id = 'mm-disc-vendor-pop';
    document.body.appendChild(pop);
    return pop;
  }
  function bindVendorFilterPicker(btn, vendors, onSelect) {
    if (!btn) return;
    const pop = ensureVendorFilterPopover();
    const rowHtml = (v) => `
      <button type="button" class="mm-vf-row" data-vendor="${esc(v)}">
        <span class="mm-vf-row-mark">${vendorFilterLogo(v)}</span>
        <span class="mm-vf-row-name">${esc(vendorDisplayName(v))}</span>
      </button>`;
    const allHtml = `
      <button type="button" class="mm-vf-row" data-vendor="">
        <span class="mm-vf-row-mark">${GENERIC_PROVIDER_SVG}</span>
        <span class="mm-vf-row-name">All providers</span>
      </button>`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const wasOpen = pop.classList.contains('open');
      $$('.popover').forEach(p => p.classList.remove('open'));
      if (wasOpen) return;
      pop.innerHTML = `<div class="mm-vf-list">${allHtml}${vendors.map(rowHtml).join('')}</div>`;
      $$('.mm-vf-row', pop).forEach(row => row.addEventListener('click', () => {
        const v = row.dataset.vendor;
        pop.classList.remove('open');
        btn.querySelector('.mm-disc-vendor-trigger-mark').innerHTML = v ? vendorFilterLogo(v) : GENERIC_PROVIDER_SVG;
        btn.querySelector('.mm-disc-vendor-trigger-name').textContent = v ? vendorDisplayName(v) : 'All providers';
        onSelect(v);
      }));
      pop.classList.add('open');
      requestAnimationFrame(() => window.__kryexAnchorPopover?.(btn, pop, { align: 'right', preferBelow: true }));
    });
  }

  /* ── List view ───────────────────────────────────────────────────────── */
  function renderList() {
    const c = content(); if (!c) return;
    const managed = db.models.filter(m => m.kryex_managed);
    const own     = db.models.filter(m => !m.kryex_managed);
    // Absent (older backend, or prototype mode) reads as enabled — this
    // only ever narrows what the UI allows, never grants anything the
    // server itself wouldn't already accept.
    const locked  = db.local_models_enabled === false;

    const badge = (m) => {
      const b = [];
      if (m.id === db.active_code_id) b.push(`<span class="badge badge-accent">ACTIVE · CODE</span>`);
      if (m.id === db.active_ask_id && db.active_ask_id !== db.active_code_id) b.push(`<span class="badge badge-ok">ACTIVE · ASK</span>`);
      if (m.kryex_managed) b.push(`<span class="badge">MANAGED</span>`);
      return b.join('');
    };
    // Context window used to sit right in the row as a filled pill — read
    // as a heavy, "loading skeleton"-ish capsule when every row had one.
    // The full picture (context, inputs, endpoint, still-finding-limit
    // status) now lives one click away on the row's own detail page
    // (renderDetail, below) — the list stays a clean scan: name + where
    // it's routed.
    // Real user instruction: "provider name and then the model name, that's
    // enough" — the row used to append the raw endpoint URL to the
    // subtitle ("Anthropic · bhura-mhuqlv16-eastus2.services.ai.azure.com/
    // anthropic/v1/messag…"), which just added noise this list doesn't
    // need (the full endpoint already lives one click away on the detail
    // page). Subtitle is now just the clean provider name. A real logo —
    // Kryex's own mark for a Kryex-managed entry (billed/routed through
    // Kryex's gateway, not the user's own key), the real provider's mark
    // otherwise — replaces having no icon at all.
    const row = (m) => `
      <div class="mm-row" data-id="${esc(m.id)}" data-text="${esc(((m.label || '') + ' ' + (m.model_id || '') + ' ' + provName(m.provider)).toLowerCase())}" tabindex="0" role="button" aria-label="View ${esc(m.label || m.model_id || m.id)} details">
        <span class="mm-row-mark${m.kryex_managed ? ' mm-row-mark-img' : ''}">${m.kryex_managed ? KRYEX_LOGO_IMG : savedRowLogo(m)}</span>
        <div class="mm-info">
          <div class="mm-name">${esc(m.label || m.model_id || m.id)}</div>
          <div class="mm-sub">${esc(provName(m.provider))}</div>
        </div>
        <div class="mm-badges">${badge(m)}</div>
        <div class="mm-actions">
          <button class="btn btn-sm mm-test" data-id="${esc(m.id)}">Test</button>
          ${m.kryex_managed ? '' : `
            <button class="btn btn-icon btn-sm mm-edit" data-id="${esc(m.id)}" title="${locked ? 'Editing is disabled by your organization' : 'Edit'}" ${locked ? 'disabled' : ''}><svg class="ico ico-sm"><use href="#i-pencil"/></svg></button>
            <button class="btn btn-icon btn-sm mm-del" data-id="${esc(m.id)}" title="Remove"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>`}
        </div>
      </div>`;

    c.innerHTML = `
      <div class="mm-head">
        <div>
          <h2>Models</h2>
          <p class="mm-caption">Connect any provider — one API key can power many models.</p>
        </div>
        <div class="mm-head-actions">
          ${helpBtnHtml()}
          <div class="mm-list-search-wrap">
            <svg class="ico ico-sm"><use href="#i-search"/></svg>
            <input type="text" class="mm-list-search" id="mm-list-search" placeholder="Search models" autocomplete="off">
          </div>
          <button class="btn btn-primary btn-sm" id="mm-add" title="${locked ? 'Disabled by your organization' : ''}" ${locked ? 'disabled' : ''}><svg class="ico ico-sm"><use href="#i-plus"/></svg> Add model</button>
        </div>
      </div>
      ${locked ? `<div class="mm-locked-note">
          <svg class="ico ico-sm"><use href="#i-lock"/></svg>
          <span>Your organization has disabled local/own-model configuration for this account. Kryex-managed models below still work — ask your admin to change this.</span>
        </div>` : ''}
      <div class="mm-list" id="mm-list">
        ${own.map(row).join('') || `<div class="mm-empty">
          <div class="mm-empty-title">No models configured yet</div>
          <div class="mm-empty-sub">Add a provider API key — you can attach every model that key unlocks.</div>
        </div>`}
        ${managed.length ? `<div class="mm-group-label">Kryex managed · free tier</div>` + managed.map(row).join('') : ''}
      </div>
      <div class="mm-empty-mini" id="mm-search-empty" hidden>No models match your search.</div>`;
    scopeModels(c);
    bindHelpButton(c);

    if (!locked) {
      $('#mm-add')?.addEventListener('click', () => { view = { mode: 'form' }; renderForm(); });
    }
    // Real user instruction: "Discover local" (jump straight to Ollama's
    // auto-discovery) is gone — a user who wants a local LLM already
    // reaches Ollama/LM Studio through the normal Add model → provider
    // picker flow, same as every other provider, no dedicated shortcut
    // needed. This slot is now a live search over the models ALREADY
    // configured on this page (label, model id, provider name) — distinct
    // from "Search models" on the Add-model form, which discovers NEW
    // models from a provider's own catalog.
    $('#mm-list-search')?.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      let anyVisible = false;
      $$('.mm-row', c).forEach(r => {
        const match = !q || r.dataset.text.includes(q);
        r.style.display = match ? '' : 'none';
        if (match) anyVisible = true;
      });
      $$('.mm-group-label', c).forEach(lbl => {
        let n = lbl.nextElementSibling, hasVisible = false;
        while (n && n.classList.contains('mm-row')) { if (n.style.display !== 'none') hasVisible = true; n = n.nextElementSibling; }
        lbl.style.display = hasVisible ? '' : 'none';
      });
      const emptyEl = $('#mm-search-empty', c);
      if (emptyEl) emptyEl.hidden = !q || anyVisible;
    });

    $$('.mm-test', c).forEach(b => b.addEventListener('click', async () => {
      const m = db.models.find(x => x.id === b.dataset.id); if (!m) return;
      b.disabled = true; b.textContent = 'Testing…';
      try {
        const r = await apiTest({ ...m, api_key: MASK });
        b.disabled = false;
        b.innerHTML = r?.ok ? `<span style="color:var(--ok)">✓ ${r.latency_ms ? r.latency_ms + 'ms' : 'OK'}</span>`
                            : `<span style="color:var(--danger)" title="${esc(r?.error || '')}">✕ Failed</span>`;
        setTimeout(() => { b.textContent = 'Test'; }, 3200);
      } catch (e) { b.disabled = false; b.innerHTML = `<span style="color:var(--danger)">✕</span>`; setTimeout(() => { b.textContent = 'Test'; }, 3200); }
    }));

    $$('.mm-edit', c).forEach(b => b.addEventListener('click', () => {
      const m = db.models.find(x => x.id === b.dataset.id); if (!m) return;
      view = { mode: 'form', model: m }; renderForm();
    }));

    // Row click opens the read-only detail page — Test/Edit/Remove inside
    // .mm-actions keep their own handlers above and stop this from firing.
    $$('.mm-row', c).forEach(rowEl => {
      const openDetail = () => {
        const m = db.models.find(x => x.id === rowEl.dataset.id); if (!m) return;
        view = { mode: 'detail', model: m }; renderDetail();
      };
      rowEl.addEventListener('click', e => { if (!e.target.closest('.mm-actions')) openDetail(); });
      rowEl.addEventListener('keydown', e => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('.mm-actions')) { e.preventDefault(); openDetail(); }
      });
    });

    $$('.mm-del', c).forEach(b => b.addEventListener('click', () => {
      const rowEl = b.closest('.mm-row');
      const m = db.models.find(x => x.id === b.dataset.id); if (!rowEl || !m) return;
      rowEl.innerHTML = `
        <div class="mm-info"><div class="mm-name">Remove “${esc(m.label || m.model_id)}”?</div>
        <div class="mm-sub">This only removes the local configuration — nothing at the provider changes.</div></div>
        <div class="mm-actions">
          <button class="btn btn-danger btn-sm mm-del-yes">Remove</button>
          <button class="btn btn-outline btn-sm mm-del-no">Keep</button>
        </div>`;
      rowEl.querySelector('.mm-del-yes').addEventListener('click', async () => {
        await apiDelete(m.id); await refresh(); renderList();
      });
      rowEl.querySelector('.mm-del-no').addEventListener('click', () => renderList());
    }));
  }

  /* ── Detail view (click a row) ───────────────────────────────────────────
     Everything the composer's own model-picker tooltip already knows about
     a model (provider, context, inputs — see inputsFor/ctxTooltipLine/
     provName above) shown as a real page instead of a hover-only tooltip,
     plus this model's own token usage pulled from the SAME real usage feed
     Settings → Usage uses (window.__kryexGetUsageSummary, exposed by
     usage.js). Reuses the exact same "back + full page" shape the edit
     form already established, not a modal. */
  function normUsageKey(s) {
    return String(s || '').toLowerCase().replace(/^kryex[/-]/, '').replace(/[^a-z0-9]/g, '');
  }
  // Best-effort: the usage feed's `model` strings are Kryex Cloud's own
  // gateway slugs, a separate id space from a configured model's local
  // id/model_id/label — there's no guaranteed exact key shared between
  // them, so this matches on normalized equality or containment rather
  // than assuming a fixed format either side.
  function matchesUsageModel(m, usageModelKey) {
    const a = normUsageKey(usageModelKey);
    if (!a) return false;
    const candidates = [m.model_id, m.id, m.label].map(normUsageKey).filter(s => s.length >= 3);
    return candidates.some(b => a === b || (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))));
  }
  function renderDetail() {
    const c = content(); if (!c) return;
    const m = view.model;
    if (!m) { view = { mode: 'list' }; renderList(); return; }
    const locked = db.local_models_enabled === false;
    const badges = [];
    if (m.id === db.active_code_id) badges.push('<span class="badge badge-accent">ACTIVE · CODE</span>');
    if (m.id === db.active_ask_id && db.active_ask_id !== db.active_code_id) badges.push('<span class="badge badge-ok">ACTIVE · ASK</span>');
    if (m.kryex_managed) badges.push('<span class="badge">MANAGED</span>');

    const ctxLine = ctxTooltipLine(m);
    const range = view.usageDays || 14;

    c.innerHTML = `
      <button class="mm-back" id="mm-back"><svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Models</button>
      <div class="mm-detail-head">
        <h2>${esc(m.label || m.model_id || m.id)}</h2>
        <div class="mm-badges">${badges.join('')}</div>
        <span class="mm-detail-mark${m.kryex_managed ? ' mm-detail-mark-img' : ''}" title="${esc(m.kryex_managed ? 'Kryex' : provName(m.provider))}">${m.kryex_managed ? KRYEX_LOGO_IMG : savedRowLogo(m)}</span>
      </div>
      <div class="mm-info-grid">
        <div class="mm-info-row"><span class="mm-info-label">Provider</span><span class="mm-info-value" style="font-family:var(--font-ui)">${esc(provName(m.provider))}</span></div>
        <div class="mm-info-row"><span class="mm-info-label">Model ID</span><span class="mm-info-value">${esc(m.model_id || m.id)}</span></div>
        <div class="mm-info-row"><span class="mm-info-label">Routed via</span><span class="mm-info-value" style="font-family:var(--font-ui)">${m.kryex_managed ? 'Kryex gateway' : esc((m.base_url || '').replace(/^https?:\/\//, '') || 'Direct API')}</span></div>
        <div class="mm-info-row"><span class="mm-info-label">Context</span><span class="mm-info-value${/still finding/.test(ctxLine) ? ' warn' : ''}" style="font-family:var(--font-ui)">${esc(ctxLine) || '—'}</span></div>
        <div class="mm-info-row"><span class="mm-info-label">Inputs</span><span class="mm-info-value" style="font-family:var(--font-ui)">${esc(inputsLabel(inputsFor(m)))}</span></div>
        <div class="mm-info-row"><span class="mm-info-label">Thinking</span><span class="mm-info-value" style="font-family:var(--font-ui)">${esc(thinkingLabel(m))}</span></div>
      </div>
      <div class="mm-form-actions" style="margin-bottom:var(--s-5)">
        <button class="btn btn-sm" id="mm-detail-test">Test connection</button>
        ${m.kryex_managed ? '' : `<button class="btn btn-outline btn-sm" id="mm-detail-edit" ${locked ? 'disabled title="Editing is disabled by your organization"' : ''}>Edit</button>`}
      </div>
      <div class="mm-usage-head">
        <h3 class="set-subhead" style="margin:0">Token usage — this model</h3>
        <div class="mm-usage-range" id="mm-usage-range">
          ${[[1, 'Today'], [7, '7d'], [14, '14d'], [30, '30d']].map(([d, lbl]) => `<button data-days="${d}" class="${d === range ? 'active' : ''}">${lbl}</button>`).join('')}
        </div>
      </div>
      <div class="cap-warn-note">
        <svg class="ico ico-sm"><use href="#i-alert"/></svg>
        <span>Raw tokens actually sent and received — not a cost figure. Your
        provider may apply prompt-caching discounts on top of these counts
        (often 50-90% off the cached portion), so the real dollar amount
        billed is frequently lower than these tokens × this model's listed
        rate would suggest. Check your provider's own billing dashboard for
        the actual amount charged.</span>
      </div>
      <div id="mm-usage-body"><div class="mm-usage-empty">Loading…</div></div>`;
    scopeModels(c);

    $('#mm-back')?.addEventListener('click', () => { view = { mode: 'list' }; renderList(); });
    $('#mm-detail-edit')?.addEventListener('click', () => { view = { mode: 'form', model: m }; renderForm(); });
    $('#mm-detail-test')?.addEventListener('click', async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Testing…';
      try {
        const r = await apiTest({ ...m, api_key: MASK });
        b.disabled = false;
        b.innerHTML = r?.ok ? `<span style="color:var(--ok)">✓ ${r.latency_ms ? r.latency_ms + 'ms' : 'OK'}</span>`
                            : `<span style="color:var(--danger)" title="${esc(r?.error || '')}">✕ Failed</span>`;
        setTimeout(() => { b.textContent = 'Test connection'; }, 3200);
      } catch { b.disabled = false; b.innerHTML = `<span style="color:var(--danger)">✕</span>`; setTimeout(() => { b.textContent = 'Test connection'; }, 3200); }
    });
    $$('#mm-usage-range button', c).forEach(btn => btn.addEventListener('click', () => {
      view.usageDays = Number(btn.dataset.days);
      renderDetail();
    }));

    loadDetailUsage(m, range);
  }

  const fmtLedgerN = (n) => { n = Number(n) || 0; return n >= 1_000_000 ? (n / 1_000_000).toFixed(1) + 'M' : n >= 1_000 ? (n / 1_000).toFixed(1) + 'k' : String(Math.round(n)); };
  const ledgerTsAgo = (iso) => {
    if (!iso) return '—';
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
  };
  // Hand-rolled — no chart library exists anywhere in this app (same
  // reasoning usage.js's own chart comment gives). One stacked bar per
  // calendar day, input below/output above, scaled to the tallest day in
  // range; zero-filled so the trailing empty days still read as time
  // passing, not as if the range were shorter. Bar width is CAPPED and the
  // whole row centered — without a cap, picking "Today" (n=1) stretched
  // that single bar across the full chart width, which read as a broken
  // chart rather than "one day of data". --s1/--s2 are the same CVD-
  // validated categorical colors the real Usage page's own chart uses
  // (tokens.css), swapped in for the old accent-blue/muted-gray pairing
  // that made output nearly invisible against the background.
  function renderDailyBarChart(series) {
    const W = 600, H = 110, gap = 3, maxBarW = 56;
    const n = series.length || 1;
    const barW = Math.min(maxBarW, Math.max(1.5, (W - gap * (n - 1)) / n));
    const rowW = n * barW + (n - 1) * gap;
    const startX = Math.max(0, (W - rowW) / 2);
    const max = Math.max(1, ...series.map(d => d.input + d.output));
    const bars = series.map((d, i) => {
      const x = startX + i * (barW + gap);
      const hasData = (d.input + d.output) > 0;
      const hIn = (d.input / max) * H, hOut = (d.output / max) * H;
      const yIn = H - hIn, yOut = yIn - hOut;
      const visible = hasData
        ? `<rect x="${x.toFixed(1)}" y="${yIn.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(hIn, 0.5).toFixed(1)}" fill="var(--s1)" rx="1"/>
           <rect x="${x.toFixed(1)}" y="${yOut.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(hOut, 0.5).toFixed(1)}" fill="var(--s2)" rx="1"/>`
        : `<rect x="${x.toFixed(1)}" y="${(H - 1.5).toFixed(1)}" width="${barW.toFixed(1)}" height="1.5" fill="var(--line)"/>`;
      // Invisible full-height hit target — a real designed tooltip (bound
      // in bindDailyBarChartTooltips, below) replaces the browser's native
      // <title> hover, which showed as an unstyled OS tooltip with no
      // relation to the app's own design.
      return `<g>${visible}<rect class="mm-chart-hit" x="${x.toFixed(1)}" y="0" width="${barW.toFixed(1)}" height="${H}" fill="transparent"
        data-day="${escXml(d.day)}" data-input="${d.input}" data-output="${d.output}"/></g>`;
    }).join('');
    const first = series[0]?.day, last = series[series.length - 1]?.day;
    return `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="110" preserveAspectRatio="xMidYMid meet" style="display:block" id="mm-daily-chart">${bars}</svg>
      <div style="display:flex;justify-content:space-between;margin-top:4px" class="mm-usage-stat-lbl">
        <span>${esc(first || '')}</span>
        <span style="display:flex;align-items:center;gap:5px"><i style="display:inline-block;width:7px;height:7px;border-radius:2px;background:var(--s1)"></i>input <i style="display:inline-block;width:7px;height:7px;border-radius:2px;background:var(--s2);margin-left:6px"></i>output</span>
        <span>${esc(last || '')}</span>
      </div>`;
  }
  function escXml(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  // A real, app-styled floating tooltip for the chart — reuses the exact
  // same card the composer's model tooltip already uses (.mm-picker-tip/
  // .mm-tip-row) so it never reads as a second, different design system.
  function _chartTipEl() {
    let el = $('#mm-chart-tip');
    if (!el) {
      el = document.createElement('div');
      el.id = 'mm-chart-tip';
      el.className = 'mm-picker-tip';
      document.body.appendChild(el);
    }
    return el;
  }
  function _showChartTip(rect, clientX, clientY) {
    const el = _chartTipEl();
    const { day, input, output } = rect.dataset;
    const total = Number(input) + Number(output);
    el.innerHTML = total > 0 ? `
      <div class="mm-tip-name">${esc(day)}</div>
      <div class="mm-tip-row"><span>Input</span><b>${fmtLedgerN(input)}</b></div>
      <div class="mm-tip-row"><span>Output</span><b>${fmtLedgerN(output)}</b></div>
      <div class="mm-tip-row"><span>Total</span><b>${fmtLedgerN(total)}</b></div>`
      : `<div class="mm-tip-name">${esc(day)}</div><div class="mm-tip-row"><span>No usage</span></div>`;
    el.style.display = 'block';
    const tipW = el.offsetWidth || 180, tipH = el.offsetHeight || 60;
    const left = Math.min(clientX + 12, window.innerWidth - tipW - 8);
    const top = Math.max(8, clientY - tipH - 12);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }
  function _hideChartTip() {
    const el = $('#mm-chart-tip');
    if (el) el.style.display = 'none';
  }
  function bindDailyBarChartTooltips(container) {
    $$('.mm-chart-hit', container).forEach(rect => {
      rect.addEventListener('mouseenter', e => _showChartTip(rect, e.clientX, e.clientY));
      rect.addEventListener('mousemove', e => _showChartTip(rect, e.clientX, e.clientY));
      rect.addEventListener('mouseleave', _hideChartTip);
    });
  }
  // Same safety net _hidePickerTip already relies on — a fixed-position
  // tooltip has no natural DOM-removal moment (switching range/section
  // replaces the chart under it, not the tooltip element itself, which
  // lives on document.body), so anything that could leave it stranded
  // on screen clears it too.
  document.addEventListener('click', _hideChartTip);
  window.addEventListener('resize', _hideChartTip);
  window.addEventListener('blur', _hideChartTip);

  const CTX_CAT_COLORS_LOCAL = { sysTools: '#f0883e', prompt: '#3fb950', mcp: '#8b8fa8' };
  // Same colors the live context-bar popover uses for these three
  // categories — this IS the same real per-turn breakdown (see model-
  // usage-ledger.js's onTurnDoneBreakdown), just read back for a local
  // model's own detail page. Deliberately narrowed to ONLY the categories
  // that describe something stable about the MODEL/tool-config — Messages
  // and Free space describe how full ONE conversation happened to be at
  // one moment, which varies wildly turn to turn and has nothing to do
  // with the model itself, so showing them here (a single frozen snapshot)
  // was more likely to mislead than inform. No segmented full-window bar
  // either, for the same reason — without Free space anchoring it, the bar
  // would be almost entirely blank space and add nothing a plain number
  // doesn't already say better.
  function renderLatestBreakdown(bd) {
    // A response with no real model_window means the fetch never actually
    // landed real data (see model-usage-ledger.js's breakdownIsEmpty) — a
    // stale record saved by an earlier build self-heals here instead of
    // showing a misleading "0-token window".
    if (!bd || !bd.modelWindow) return '';
    const win = bd.modelWindow;
    const pct = (n) => (n / win) * 100;
    const row = (key, label, val) => `
      <div class="ctxb2-row">
        <i class="ctxb2-swatch" style="background:${CTX_CAT_COLORS_LOCAL[key]}"></i>
        <span class="ctxb2-label">${label}</span>
        <span class="ctxb2-value num">${fmtLedgerN(val)}</span>
        <span class="ctxb2-pct num">${pct(val).toFixed(1)}%</span>
      </div>`;
    return `
      <h3 class="set-subhead" style="margin:var(--s-4) 0 var(--s-2)">Tool &amp; prompt overhead</h3>
      ${row('sysTools', 'System tools', bd.systemTools)}
      ${row('prompt', 'System prompt', bd.systemPrompt)}
      ${row('mcp', 'MCP tools', bd.mcpTools)}
      <div class="mm-hint-line" style="margin-top:var(--s-2)">Real cost of this model's tool definitions and system prompt, as of your most recent turn with it — the exact same numbers the live context bar's own breakdown shows. Percentage is of its ${fmtLedgerN(win)}-token window.</div>`;
  }

  // A model using your OWN provider API key never touches Kryex Cloud, so
  // there's nothing there for the gateway-based path below to see. This
  // reads a REAL local ledger instead — every number here comes straight
  // from this model's own actual 'usage'/'done' SSE events as they
  // happened (see model-usage-ledger.js), never estimated or fabricated.
  function renderLocalLedgerUsage(m, days) {
    const body = $('#mm-usage-body');
    if (!body) return;
    const sum = window.__kryexModelUsageLedger?.summaryFor(m.id, days);
    if (!sum || (sum.input <= 0 && sum.output <= 0)) {
      const rangeLabel = days === 1 ? ' today' : days < 3650 ? ` in the last ${days} days` : '';
      body.innerHTML = `<div class="mm-usage-empty">No local usage recorded yet for this model${rangeLabel} — Kryex only sees spend for models using your own API key by watching the requests you actually send, so this starts filling in from your next message with it.</div>`;
      return;
    }
    const series = window.__kryexModelUsageLedger?.dailySeriesFor(m.id, days) || [];
    const breakdown = window.__kryexModelUsageLedger?.latestBreakdownFor(m.id);
    // All-time lives in its own section, deliberately separate from the
    // range-scoped tiles above — sitting them side by side in the same grid
    // made "tokens" and "all-time total" look like an accidental duplicate
    // whenever the selected range happened to cover this model's entire
    // history (e.g. 14d picked but the model's only been used for 3 days).
    // Its own label makes clear it's a different kind of number: never
    // affected by the 7d/14d/30d/Today filter above it.
    body.innerHTML = `
      <div class="mm-usage-stats">
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtLedgerN(sum.input + sum.output)}</div><div class="mm-usage-stat-lbl">tokens</div></div>
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtLedgerN(sum.input)}</div><div class="mm-usage-stat-lbl">input</div></div>
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtLedgerN(sum.output)}</div><div class="mm-usage-stat-lbl">output</div></div>
      </div>
      <div class="mm-usage-stats" style="grid-template-columns:repeat(2,1fr)">
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtLedgerN(sum.turns)}</div><div class="mm-usage-stat-lbl">requests</div></div>
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${ledgerTsAgo(sum.lastUsedTs)}</div><div class="mm-usage-stat-lbl">last used</div></div>
      </div>
      <div class="mm-info-grid" style="padding:var(--s-3) var(--s-3) var(--s-2)">${renderDailyBarChart(series)}</div>
      ${renderLatestBreakdown(breakdown) || renderBreakdownDiagnostic(m.id)}
      <h3 class="set-subhead" style="margin:var(--s-4) 0 var(--s-2)">All-time</h3>
      <div class="mm-usage-stats">
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtLedgerN(sum.allTime.input + sum.allTime.output)}</div><div class="mm-usage-stat-lbl">tokens</div></div>
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtLedgerN(sum.allTime.input)}</div><div class="mm-usage-stat-lbl">input</div></div>
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtLedgerN(sum.allTime.output)}</div><div class="mm-usage-stat-lbl">output</div></div>
      </div>
      <div class="mm-hint-line" style="margin-top:var(--s-2)">Tracked locally on this machine from your own real requests — Kryex Cloud never sees traffic for a key that isn't its own, so nothing here leaves your computer. No per-call breakdown of input vs. tool-call tokens is kept for the totals above — the backend doesn't report one, and estimating it would be a guess, not a real number.</div>`;
    bindDailyBarChartTooltips(body);
  }
  // Surfaces WHY the tool/prompt overhead section is missing instead of
  // just silently looking absent — was it never even attempted, or did the
  // real backend call fail/come back empty? Reads model-usage-ledger.js's
  // in-memory (this-session-only) attempt log; never fabricates a reason.
  function renderBreakdownDiagnostic(modelId) {
    const a = window.__kryexModelUsageLedger?.lastAttemptFor(modelId);
    if (!a) return '';
    const why = a.status === 'no-rpc' ? "couldn't reach the backend from here"
      : a.status === 'error' ? `the request failed (${escapeAttr(a.detail)})`
      : 'the backend returned nothing usable, twice in a row';
    return `<div class="mm-usage-empty" style="margin-top:var(--s-3)">Tried to fetch tool &amp; prompt overhead after your last message with this model, but ${why}. Check the browser console (look for "[model-ledger]") for the full detail.</div>`;
  }
  function escapeAttr(s) { return String(s ?? '').replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])); }

  async function loadDetailUsage(m, days) {
    const body = $('#mm-usage-body');
    if (!body) return;
    if (!m.kryex_managed) { renderLocalLedgerUsage(m, days); return; }
    if (!window.__kryexGetUsageSummary) {
      body.innerHTML = `<div class="mm-usage-empty">Usage isn't available right now.</div>`;
      return;
    }
    let data;
    try { data = await window.__kryexGetUsageSummary(days); }
    catch { body.innerHTML = `<div class="mm-usage-empty">Couldn't load usage right now.</div>`; return; }
    if (view.mode !== 'detail' || view.model?.id !== m.id) return; // navigated away while this was in flight
    const daily  = (data?.daily  || []).filter(r => matchesUsageModel(m, r.model));
    const recent = (data?.recent || []).filter(r => matchesUsageModel(m, r.model)).slice(0, 6);
    if (!daily.length && !recent.length) {
      body.innerHTML = `<div class="mm-usage-empty">No usage recorded for this model in the last ${days} days.</div>`;
      return;
    }
    const fmtN = (n) => { n = Number(n) || 0; return n >= 1_000_000 ? (n / 1_000_000).toFixed(1) + 'M' : n >= 1_000 ? (n / 1_000).toFixed(1) + 'k' : String(Math.round(n)); };
    const tsAgo = (iso) => {
      if (!iso) return '—';
      const s = (Date.now() - new Date(iso.endsWith('Z') ? iso : iso + 'Z').getTime()) / 1000;
      if (s < 60) return 'just now';
      if (s < 3600) return `${Math.floor(s / 60)}m ago`;
      if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
      return `${Math.floor(s / 86400)}d ago`;
    };
    const recentHtml = recent.map(r => `
        <div class="model-card">
          <div class="m-info">
            <div class="m-name">${tsAgo(r.ts)} <span class="num" style="color:var(--text-4)">${fmtN((r.tokens_in || 0) + (r.tokens_out || 0))} tok</span></div>
            <div class="m-sub">${fmtN(r.tokens_in || 0)} in · ${fmtN(r.tokens_out || 0)} out${r.duration_ms ? ` · ${Math.round(r.duration_ms / 100) / 10}s` : ''}</div>
          </div>
          <span class="badge ${r.status === 'ok' ? 'badge-ok' : 'badge-danger'}">${r.status === 'ok' ? 'OK' : esc(r.status || 'error')}</span>
        </div>`).join('');

    // Same layout as a model you configured yourself (tiles, the daily input/output chart with its
    // tooltip, tool & prompt overhead, all-time), built from what the Kryex gateway recorded: for these
    // models the gateway is the authoritative record (the local ledger deliberately excludes them so the
    // two can never disagree). A cloud too old to report the input/output split keeps the simple view.
    const hasSplit = daily.some(r => r.tokens_in !== undefined);
    if (!hasSplit) {
      const totalTokens = daily.reduce((a, r) => a + (r.tokens || 0), 0);
      const totalRequests = daily.reduce((a, r) => a + (r.requests || 0), 0);
      body.innerHTML = `
      <div class="mm-usage-stats">
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtN(totalTokens)}</div><div class="mm-usage-stat-lbl">tokens</div></div>
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtN(totalRequests)}</div><div class="mm-usage-stat-lbl">requests</div></div>
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${tsAgo(recent[0]?.ts)}</div><div class="mm-usage-stat-lbl">last used</div></div>
      </div>
      ${recentHtml}`;
      return;
    }
    const sumOf = (key) => daily.reduce((a, r) => a + (r[key] || 0), 0);
    const totalIn = sumOf('tokens_in'), totalOut = sumOf('tokens_out'), totalRequests = sumOf('requests');
    const byDay = new Map();
    for (const r of daily) { const d = byDay.get(r.day) || { input: 0, output: 0 }; d.input += r.tokens_in || 0; d.output += r.tokens_out || 0; byDay.set(r.day, d); }
    const series = [];
    const todayIso = new Date().toISOString().slice(0, 10);          // the gateway records UTC days
    for (let i = days - 1; i >= 0; i--) {
      const dt = new Date(todayIso + 'T00:00:00Z'); dt.setUTCDate(dt.getUTCDate() - i);
      const day = dt.toISOString().slice(0, 10), v = byDay.get(day) || { input: 0, output: 0 };
      series.push({ day, input: v.input, output: v.output });
    }
    const pickFor = (obj) => { for (const k of Object.keys(obj || {})) if (matchesUsageModel(m, k)) return obj[k]; return null; };
    const ov = pickFor(data?.overhead), allT = pickFor(data?.all_time);
    const ovRow = (key, label, val) => `
      <div class="ctxb2-row">
        <i class="ctxb2-swatch" style="background:${CTX_CAT_COLORS_LOCAL[key]}"></i>
        <span class="ctxb2-label">${label}</span>
        <span class="ctxb2-value num">${fmtLedgerN(val)}</span>
        <span class="ctxb2-pct num">${ov.avg_input ? ((val / ov.avg_input) * 100).toFixed(1) : '0.0'}%</span>
      </div>`;
    const overheadHtml = ov ? `
      <h3 class="set-subhead" style="margin:var(--s-4) 0 var(--s-2)">Tool &amp; prompt overhead</h3>
      ${ovRow('sysTools', 'System tools', ov.system_tools)}
      ${ovRow('prompt', 'System prompt', ov.system_prompt)}
      ${ovRow('mcp', 'MCP tools', ov.mcp_tools)}
      <div class="mm-hint-line" style="margin-top:var(--s-2)">Average per request over this range, from ${fmtN(ov.measured)} of your requests with this model. The Kryex gateway measures each request's system prompt and tool definitions (an estimate, characters ÷ 4, the same way the live context bar estimates it). The percentage is of the average input (${fmtN(ov.avg_input)} tokens). Requests made before the gateway started measuring aren't included.</div>` : '';
    const allTimeHtml = allT ? `
      <h3 class="set-subhead" style="margin:var(--s-4) 0 var(--s-2)">All-time</h3>
      <div class="mm-usage-stats">
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtN((allT.tokens_in || 0) + (allT.tokens_out || 0))}</div><div class="mm-usage-stat-lbl">tokens</div></div>
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtN(allT.tokens_in)}</div><div class="mm-usage-stat-lbl">input</div></div>
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtN(allT.tokens_out)}</div><div class="mm-usage-stat-lbl">output</div></div>
      </div>` : '';
    body.innerHTML = `
      <div class="mm-usage-stats">
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtN(totalIn + totalOut)}</div><div class="mm-usage-stat-lbl">tokens</div></div>
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtN(totalIn)}</div><div class="mm-usage-stat-lbl">input</div></div>
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtN(totalOut)}</div><div class="mm-usage-stat-lbl">output</div></div>
      </div>
      <div class="mm-usage-stats" style="grid-template-columns:repeat(2,1fr)">
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${fmtN(totalRequests)}</div><div class="mm-usage-stat-lbl">requests</div></div>
        <div class="mm-usage-stat"><div class="mm-usage-stat-val num">${tsAgo(recent[0]?.ts)}</div><div class="mm-usage-stat-lbl">last used</div></div>
      </div>
      <div class="mm-info-grid" style="padding:var(--s-3) var(--s-3) var(--s-2)">${renderDailyBarChart(series)}</div>
      ${overheadHtml}
      ${allTimeHtml}
      ${recentHtml ? `<h3 class="set-subhead" style="margin:var(--s-4) 0 var(--s-2)">Recent requests</h3>${recentHtml}` : ''}
      <div class="mm-hint-line" style="margin-top:var(--s-2)">Recorded by the Kryex gateway for your account. Raw tokens, not a cost figure.</div>`;
    bindDailyBarChartTooltips(body);
  }

  /* ── Form view (add / edit) ──────────────────────────────────────────── */
  function renderForm() {
    const c = content(); if (!c) return;
    const m = view.model || {};
    const isEdit = !!m.id;
    const provider = view.provider || m.provider || view.preset || 'anthropic';
    view.provider = provider;
    const P = PROVIDERS[provider] || {};
    const headers = view.headers || Object.entries(m.extra_headers || {}).map(([k, v]) => ({ k, v }));
    view.headers = headers;

    // Two-column LABEL | CONTROL row — real user instruction: match a
    // reference layout's "one clean, vertically aligned label column /
    // control column" grid instead of the old label-above-input stack.
    // Presentation only: every field id, value, placeholder and hint below
    // is the exact same content that was already here — nothing invented,
    // nothing removed, gather()/validate()/save() untouched.
    const fieldRow = (labelHtml, controlHtml, hint = '') => `
      <div class="mm-field">
        ${labelHtml}
        <div class="mm-field-ctl">
          ${controlHtml}
          ${hint ? `<p class="mm-field-hint">${hint}</p>` : ''}
        </div>
      </div>`;
    const field = (id, label, value, ph, type = 'text', extraAttrs = '') => fieldRow(
      `<label for="${id}">${label}</label>`,
      `<input class="input" id="${id}" type="${type}" value="${esc(value ?? '')}" placeholder="${esc(ph ?? '')}" ${extraAttrs}>`);

    // Vertex's "key" is a whole service-account JSON file (a private key
    // inside it) — upload is the standard way comparable tools (n8n, Dify,
    // LiteLLM) hand this kind of Google credential to a server, since
    // there's no sane way to shrink a multi-line PEM key into a one-line
    // field. A manual-paste textarea sits right below it for anyone who'd
    // rather not save the file to disk first (n8n offers the same choice).
    // Both write into the SAME hidden field gather() reads, so save/validate
    // never need to know which one was used.
    const vertexJsonValue = m.id ? MASK : '';
    const keyBlock = P.vertex ? `
      ${fieldRow(`<label for="mmf-vertex-upload">Service account JSON</label>`, `
        <div class="mm-vertex-cred">
          <input type="file" id="mmf-vertex-upload" accept="application/json,.json" class="mm-vertex-file-input">
          <label for="mmf-vertex-upload" class="btn btn-outline btn-sm mm-vertex-upload-btn">
            <svg class="ico ico-sm"><use href="#i-upload"/></svg> Upload JSON key file
          </label>
          <span class="mm-vertex-filename" id="mmf-vertex-filename"></span>
        </div>
        <p class="mm-field-hint" style="margin:6px 0 2px">…or paste its contents directly:</p>
        <textarea class="input mm-vertex-paste" id="mmf-vertex-json" rows="3"
                  placeholder='{"type": "service_account", "project_id": "…", …}'>${esc(vertexJsonValue)}</textarea>
        <p class="mm-field-hint" id="mmf-vertex-cred-status" style="min-height:1.5em"></p>`)}
      ${field('mmf-vertex-region', 'Region', m.vertex_region || 'us-central1', 'us-central1')}`
    : P.aws ? `
      ${field('mmf-aws-akid', 'AWS Access Key ID', m.aws_access_key_id, 'AKIA…')}
      ${fieldRow(`<label for="mmf-aws-secret">AWS Secret Access Key</label>`, `
        <div class="mm-key-wrap">
          <input class="input" id="mmf-aws-secret" type="password" value="${esc(m.id ? MASK : '')}" placeholder="secret key">
          <button class="btn btn-sm mm-show" data-for="mmf-aws-secret">Show</button>
        </div>`)}
      ${field('mmf-aws-session', 'Session token <span class="mm-opt">optional</span>', m.aws_session_token, '')}
      ${field('mmf-aws-region', 'AWS Region', m.aws_region, 'us-east-1')}`
    : P.key ? fieldRow(`<label for="mmf-key">API key</label>`, `
        <div class="mm-key-wrap">
          <input class="input" id="mmf-key" type="password" value="${esc(m.id ? MASK : '')}" placeholder="paste key here">
          <button class="btn btn-sm mm-show" data-for="mmf-key">Show</button>
        </div>`)
      : fieldRow(`<label>API key</label>`, `<p class="mm-field-hint" style="margin-top:0">No API key needed for ${esc(P.name)}.</p>`);

    // Discovery covers openai/mistral/gemini/anthropic/bedrock/ollama/
    // lmstudio — azure-openai has no generic list-models endpoint (a
    // deployment name is per-resource, never a catalog Kryex could crawl),
    // so it's the one provider whose Model ID field has to stay in the
    // simple flow rather than move behind Advanced. Vertex joins it for the
    // same reason: Google doesn't expose a general "list every model this
    // project can use" endpoint either (confirmed directly against the real
    // API before writing this, not assumed) — the model id is just typed in,
    // same as every provider already does before trying discovery.
    const canDiscover = provider !== 'azure-openai' && !P.vertex;
    const simpleModelField = canDiscover ? '' :
      provider === 'azure-openai' ? field('mmf-model', 'Deployment name', m.model_id, 'my-gpt52-deployment')
      : field('mmf-model', 'Model ID', m.model_id, provider === 'vertex-anthropic' ? 'claude-opus-4-5' : 'gemini-2.5-flash',
              'text', P.vertex ? 'list="mmf-model-suggest"' : '');
    // Vertex has no general "list every model this project can use" endpoint
    // (checked directly against the real API, not assumed) so this can't be
    // live discovery like the other providers' "Search models" — but a
    // native <datalist> still gives a real search/pick experience for the
    // common, GA model ids, while leaving the field free-text for anything
    // newer Kryex hasn't added yet. Claude ids are Google's documented
    // naming pattern for Vertex's Anthropic partner models specifically —
    // whether any one of them is actually enabled still depends on the
    // project (Model Garden access), same as the field's own hint already says.
    const vertexModelSuggestions = !P.vertex ? '' : `
      <datalist id="mmf-model-suggest">
        ${provider === 'vertex-gemini'
          ? ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'].map(id => `<option value="${id}">`).join('')
          : ['claude-opus-4-5', 'claude-sonnet-4-5', 'claude-haiku-4-5'].map(id => `<option value="${id}">`).join('')}
      </datalist>`;
    // Real user instruction: base_url/api_version/model_id (for providers
    // that DO support discovery — the field only ever needed for manual
    // override or non-catalog cases) move into the same Advanced
    // disclosure custom headers already live in, rather than sitting in
    // the simple flow every provider shows regardless of need. Nothing
    // about validate()/gather()/save() below changed — same field ids,
    // same required-ness, only where they're drawn.
    //
    // Two providers are the exception (P.endpointUpfront), both for the
    // SAME reason: the endpoint isn't an optional override for them, it's
    // a genuinely REQUIRED field with no working default —
    //   - 'openai' ("OpenAI or compatible") exists SPECIFICALLY to point
    //     somewhere other than real OpenAI. Hiding it behind Advanced was
    //     a real live bug: a user's OpenRouter key went to api.openai.com
    //     by default and got rejected with OpenAI's own error, because
    //     nothing in the simple flow surfaced the endpoint needed changing.
    //   - 'azure-openai' has NO real default endpoint at all (the
    //     placeholder is literally "YOUR-RESOURCE") and the backend
    //     rejects a save with no base_url ("Base URL is required for
    //     Azure OpenAI"). A real user hit this blind — hidden in Advanced,
    //     they never saw the field existed and typed their resource URL
    //     into "Deployment name" instead, since that was the only URL-
    //     shaped field visible. Every OTHER provider's endpoint has a
    //     real working default and genuinely belongs behind Advanced —
    //     this isn't a blanket "always show the endpoint" change.
    const endpointUpfront = !!P.endpointUpfront;
    const advModelField = canDiscover ?
      field('mmf-model', 'Model ID', m.model_id, 'e.g. claude-opus-4-8') : '';
    const simpleEndpointField = (endpointUpfront && !P.aws)
      ? field('mmf-base', 'Endpoint URL', m.base_url ?? '', P.base || '') : '';

    // Real user instruction: the native <select> read as "too basic" next
    // to the rest of this page's premium treatment — replaced with a
    // button that opens a real picker (search + Popular/Other, real
    // logos), same visual weight as the bar it replaces, matching the
    // reference popup pattern the user supplied. gather()/validate() below
    // read `view.provider` directly (never the DOM), so nothing about
    // save/edit logic changes — only how the value gets set.
    const providerRow = fieldRow(
      `<label id="mmf-provider-label">Provider</label>`,
      `<button type="button" class="mm-provider-select mm-provider-trigger" id="mmf-provider-btn"
                ${isEdit ? 'disabled title="Provider is fixed after creation — add a new model instead"' : ''}>
         <span class="mm-provider-mark">${providerLogo(provider)}</span>
         <span class="mm-provider-trigger-name">${esc(P.name)}</span>
         <svg class="ico ico-sm mm-provider-trigger-chevron"><use href="#i-chevron-down"/></svg>
       </button>`,
      P.hint ? esc(P.hint) : '');

    c.innerHTML = `
      <button class="mm-back" id="mm-back"><svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Models</button>
      <div class="mm-head"><h2>${isEdit ? 'Edit model' : 'Add model'}</h2>${helpBtnHtml()}</div>
      <div class="mm-form">
        <div class="mm-field-group">
          ${field('mmf-label', `Label <span class="mm-opt">optional</span>`, m.label, 'e.g. Claude Opus prod')}
          ${providerRow}
          ${keyBlock}
          ${simpleEndpointField}
          ${simpleModelField}
          ${vertexModelSuggestions}
        </div>

        ${canDiscover ? `
        <div class="mm-discover-bar">
          <button class="btn btn-accent-outline btn-sm" id="mm-check"><svg class="ico ico-sm"><use href="#i-search"/></svg> Search models</button>
          <span class="mm-discover-hint">One key, many models — pick every model this credential unlocks.</span>
        </div>
        <div id="mm-discover-out"></div>` : ''}

        <details class="mm-adv" ${headers.length ? 'open' : ''}>
          <summary>Advanced <span class="mm-opt">${[!endpointUpfront && 'endpoint', advModelField && 'model ID', 'headers'].filter(Boolean).join(', ')} — APIM, gateways</span></summary>
          <div class="mm-field-group">
            ${(P.aws || P.vertex || endpointUpfront) ? '' : field('mmf-base', `Endpoint URL ${provider === 'azure-openai' ? '' : '<span class="mm-opt">optional</span>'}`, m.base_url ?? '', P.base || '')}
            ${(provider === 'anthropic' || provider === 'azure-openai') ? field('mmf-ver', 'API version', m.api_version || P.ver, P.ver || '') : ''}
            ${advModelField}
          </div>
          <p class="mm-hint-line"><span>Custom headers are sent with every request. Corporate gateways often need an extra auth or routing header.</span>
            <span>For Azure API Management, add this header:</span> <code>Ocp-Apim-Subscription-Key</code></p>
          <div id="mm-headers"></div>
          <button class="btn btn-sm" id="mm-add-header"><svg class="ico ico-sm"><use href="#i-plus"/></svg> Add header</button>
        </details>

        <div class="mm-form-status" id="mm-status"></div>
        <div class="mm-form-actions">
          <button class="btn btn-outline btn-sm" id="mm-testconn">Test connection</button>
          <span class="spacer" style="flex:1"></span>
          <button class="btn btn-outline btn-sm" id="mm-cancel">Cancel</button>
          <button class="btn btn-primary btn-sm" id="mm-save">${isEdit ? 'Save changes' : 'Save model'}</button>
        </div>
      </div>`;
    scopeModels(c);
    bindHelpButton(c);

    /* header rows editor */
    const renderHeaders = () => {
      const wrap = $('#mm-headers'); if (!wrap) return;
      wrap.innerHTML = view.headers.map((h, i) => `
        <div class="mm-header-row" data-i="${i}">
          <input class="input" placeholder="Header name" value="${esc(h.k)}" data-part="k">
          <input class="input" placeholder="Value" value="${esc(h.v)}" data-part="v">
          <button class="btn btn-icon btn-sm mm-header-del" title="Remove"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
        </div>`).join('');
      $$('.mm-header-row', wrap).forEach(rowEl => {
        const i = +rowEl.dataset.i;
        $$('input', rowEl).forEach(inp => inp.addEventListener('input', () => { view.headers[i][inp.dataset.part] = inp.value; }));
        rowEl.querySelector('.mm-header-del').addEventListener('click', () => { view.headers.splice(i, 1); renderHeaders(); });
      });
    };
    renderHeaders();
    $('#mm-add-header')?.addEventListener('click', () => { view.headers.push({ k: '', v: '' }); renderHeaders(); });

    /* show/hide secrets */
    $$('.mm-show', c).forEach(b => b.addEventListener('click', () => {
      const inp = document.getElementById(b.dataset.for); if (!inp) return;
      inp.type = inp.type === 'password' ? 'text' : 'password';
      b.textContent = inp.type === 'password' ? 'Show' : 'Hide';
    }));

    /* provider switch → re-render with fresh defaults (keep label/key typed) */
    const switchProvider = (p) => {
      view.provider = p;
      view.headers = [];
      renderForm();
      if (view.autoDiscover) $('#mm-check')?.click();
    };
    $('#mmf-provider-btn')?.addEventListener('click', () => { if (!isEdit) openProviderPicker(switchProvider, provider); });

    const gather = () => {
      const hs = {};
      view.headers.forEach(h => { if (h.k.trim()) hs[h.k.trim()] = h.v; });
      return {
        id: m.id || undefined,
        label: $('#mmf-label')?.value.trim() || '',
        provider: view.provider,
        model_id: $('#mmf-model')?.value.trim() || '',
        // Vertex's "key" field is the hidden textarea the upload button and
        // the paste-it-yourself fallback both write into (see the upload
        // change-listener below) — same MASK-on-update behavior as every
        // other provider's api_key, just a much longer string.
        api_key: ($('#mmf-vertex-json') || $('#mmf-key'))?.value ?? '',
        base_url: $('#mmf-base')?.value.trim() || '',
        api_version: $('#mmf-ver')?.value.trim() || '',
        extra_headers: hs,
        aws_access_key_id: $('#mmf-aws-akid')?.value.trim() || '',
        aws_secret_access_key: $('#mmf-aws-secret')?.value ?? '',
        aws_session_token: $('#mmf-aws-session')?.value.trim() || '',
        aws_region: $('#mmf-aws-region')?.value.trim() || '',
        vertex_region: $('#mmf-vertex-region')?.value.trim() || '',
        enabled: true,
      };
    };

    // Immediate, local feedback the instant a credential shows up — real
    // user instruction: uploading shouldn't leave the form looking exactly
    // as empty as before until someone separately clicks Test connection.
    // This is purely a client-side JSON/shape check (no network call, so it
    // works offline and instantly) — Test connection below is still the
    // only thing that confirms Vertex itself accepts it.
    const vertexCredStatus = (html) => { const s = $('#mmf-vertex-cred-status'); if (s) s.innerHTML = html; };
    const checkVertexCredInline = () => {
      const raw = $('#mmf-vertex-json')?.value ?? '';
      if (!raw || raw === MASK) { vertexCredStatus(''); return; }
      try {
        const sa = JSON.parse(raw);
        const missing = ['client_email', 'private_key', 'project_id'].filter(k => !sa[k]);
        if (missing.length) {
          vertexCredStatus(`<span class="mm-st-err"><svg class="ico ico-sm"><use href="#i-alert"/></svg> Missing from this JSON: ${esc(missing.join(', '))}.</span>`);
        } else {
          vertexCredStatus(`<span class="mm-st-ok"><svg class="ico ico-sm"><use href="#i-check"/></svg> Looks valid — ${esc(sa.client_email)} (project: ${esc(sa.project_id)}).</span>`);
        }
      } catch {
        vertexCredStatus(`<span class="mm-st-err"><svg class="ico ico-sm"><use href="#i-alert"/></svg> That doesn't look like valid JSON.</span>`);
      }
    };

    // Vertex upload: read the file client-side and drop its text straight
    // into the same hidden field the paste textarea uses — gather() above
    // never needs to know which one the user actually used.
    $('#mmf-vertex-upload')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const nameEl = $('#mmf-vertex-filename');
      if (nameEl) nameEl.textContent = file.name;
      const reader = new FileReader();
      reader.onload = () => {
        const ta = $('#mmf-vertex-json');
        if (ta) ta.value = String(reader.result || '');
        checkVertexCredInline();
      };
      reader.onerror = () => { vertexCredStatus(`<span class="mm-st-err"><svg class="ico ico-sm"><use href="#i-alert"/></svg> Could not read that file.</span>`); };
      reader.readAsText(file);
    });
    $('#mmf-vertex-json')?.addEventListener('input', checkVertexCredInline);
    checkVertexCredInline();   // picks up the masked-on-edit case too (shows nothing, which is correct)

    const status = (html) => { const s = $('#mm-status'); if (s) s.innerHTML = html; };
    const validate = (model, needModel = true) => {
      const P2 = PROVIDERS[model.provider] || {};
      if (needModel && !model.model_id) return model.provider === 'azure-openai' ? 'Deployment name is required.' : 'Model ID is required.';
      if (P2.aws && (!model.aws_access_key_id || !model.aws_secret_access_key || model.aws_secret_access_key === '' || !model.aws_region))
        return 'AWS Access Key ID, Secret Access Key and Region are required.';
      if (P2.vertex) {
        if (!model.api_key) return 'A service account JSON file is required (upload it, or paste its contents).';
        if (model.api_key !== MASK) {
          try {
            const sa = JSON.parse(model.api_key);
            const missing = ['client_email', 'private_key', 'project_id'].filter(k => !sa[k]);
            if (missing.length) return `The service account JSON is missing: ${missing.join(', ')}.`;
          } catch { return "That doesn't look like a valid service account JSON file."; }
        }
        if (!model.vertex_region) return 'A region is required (e.g. us-central1).';
        return null;
      }
      if (P2.key && !model.api_key) return 'API key is required.';
      return null;
    };

    /* test connection */
    $('#mm-testconn')?.addEventListener('click', async () => {
      const model = gather();
      const err = validate(model);
      if (err) { status(`<span class="mm-st-err"><svg class="ico ico-sm"><use href="#i-alert"/></svg> ${esc(err)}</span>`); return; }
      status(`<span class="mm-st-run">Testing connection…</span>`);
      try {
        const r = await apiTest(model);
        status(r?.ok
          ? `<span class="mm-st-ok"><svg class="ico ico-sm"><use href="#i-check"/></svg> Connected${r.latency_ms ? ` · ${r.latency_ms}ms` : ''}</span>`
          : `<span class="mm-st-err"><svg class="ico ico-sm"><use href="#i-alert"/></svg> ${esc(r?.error || 'Connection failed')}</span>`);
      } catch (e) { status(`<span class="mm-st-err"><svg class="ico ico-sm"><use href="#i-alert"/></svg> ${esc(e.message)}</span>`); }
    });

    /* discovery */
    $('#mm-check')?.addEventListener('click', async () => {
      const model = gather();
      const err = validate(model, false);
      if (err) { status(`<span class="mm-st-err"><svg class="ico ico-sm"><use href="#i-alert"/></svg> ${esc(err)}</span>`); return; }
      status('');
      const out = $('#mm-discover-out');
      out.innerHTML = `<div class="mm-disc-loading"><span class="shimmer" style="width:100%;height:34px;display:block"></span></div>`;
      try {
        const r = await apiDiscover({
          provider: model.provider, api_key: model.api_key || (m.id ? MASK : ''),
          base_url: model.base_url, id: m.id || '',
        });
        if (!r?.ok) { out.innerHTML = `<div class="mm-st-err" style="padding:var(--s-2) 0"><svg class="ico ico-sm"><use href="#i-alert"/></svg> ${esc(r?.error || 'Discovery failed')}</div>`; return; }
        renderDiscovery(out, r.models || [], model);
      } catch (e) { out.innerHTML = `<div class="mm-st-err" style="padding:var(--s-2) 0">${esc(e.message)}</div>`; }
    });

    function renderDiscovery(out, found, creds) {
      if (!found.length) { out.innerHTML = `<div class="mm-hint-line" style="padding:var(--s-2) 0">No models reported by this endpoint.</div>`; return; }
      view.checked = new Set();
      // A single credential that fronts models from many different real
      // companies (OpenRouter's whole catalog; Bedrock's cross-vendor
      // list) genuinely needs a way to narrow by WHICH company, on top of
      // the free-text filter — a plain text search doesn't help someone
      // who just wants "show me the Anthropic ones". Detected dynamically
      // from the real ids actually returned, never hardcoded to a
      // provider name, so it only appears when it's actually useful (a
      // single-vendor provider like plain Anthropic never shows it).
      const vendorOf = found.map(d => vendorNamespace(d.id));
      // Real user report: OpenRouter's actual catalog reports the SAME
      // real company under more than one raw namespace — a plain
      // "anthropic/…" listing and a "~anthropic/…" alias/variant-tier
      // listing both being genuinely Anthropic. Each ROW still shows its
      // own real, distinct id untouched (never conflated — that's the
      // whole point of showing the id as primary text elsewhere on this
      // page) — but the FILTER only needs to answer "which company", so
      // it groups by the NORMALIZED vendor key instead of showing
      // "Anthropic" as two separate, confusing entries a user would have
      // to know to check both of.
      const vendorNormOf = vendorOf.map(normalizeVendorKey);
      const distinctVendors = [...new Set(vendorNormOf.filter(Boolean))]
        .sort((a, b) => vendorDisplayName(a).localeCompare(vendorDisplayName(b)));
      const showVendorFilter = distinctVendors.length > 1;
      let selectedVendor = '';
      out.innerHTML = `
        <div class="mm-disc">
          <div class="mm-disc-head">
            <span class="mm-disc-title">Available models <span class="num">${found.length}</span></span>
            <div class="mm-disc-head-ctl">
              ${showVendorFilter ? `
              <button type="button" class="mm-disc-vendor-trigger" id="mm-disc-vendor-btn">
                <span class="mm-disc-vendor-trigger-mark">${GENERIC_PROVIDER_SVG}</span>
                <span class="mm-disc-vendor-trigger-name" id="mm-disc-vendor-name">All providers</span>
                <svg class="ico ico-xs mm-disc-vendor-trigger-chevron"><use href="#i-chevron-down"/></svg>
              </button>` : ''}
              <input class="input mm-disc-filter" id="mm-disc-filter" placeholder="Filter models…">
            </div>
          </div>
          <div class="mm-disc-list" id="mm-disc-list">
            ${found.map((d, i) => {
              // Real user report + confirmed root cause: this row used to
              // show ONLY the provider's own "friendly name" field
              // (d.label) — but what actually gets saved as model_id, and
              // what every real request is sent to, is d.id (see
              // addBtn's own apiSave call below: model_id: d.id, never
              // d.label). For most providers those two agree, but
              // confirmed live against a real Mistral discovery response:
              // several distinct real ids ("mistral-small-2603",
              // "magistral-small-latest", ...) can report the SAME
              // display name, so picking a row by its label alone
              // silently added a DIFFERENT model than the one shown. The
              // real id is now always the PRIMARY, bold text — the exact
              // string this credential will actually be called with — and
              // the provider's friendly name (when it genuinely differs)
              // is a small secondary line underneath, never hidden, never
              // substituted for the real value.
              const hasDistinctLabel = d.label && d.label !== d.id;
              // Real, sourced badges only — never a decorative claim:
              //   · context window / pricing / free -> straight from the
              //     provider's own discovery response (d.context_window,
              //     d.extra, d.free), unchanged from before.
              //   · "Vision" -> real, LIVE capability data (d.vision, see
              //     _models_discover_payload's own OpenRouter branch —
              //     architecture.input_modalities straight off the SAME
              //     discovery response this whole row is already built
              //     from) whenever the provider actually reports it.
              //     Real, reported gap this closes: the static guess table
              //     below (inputsFor) is a small, hand-maintained list of
              //     ~7 patterns — any real vision-capable model whose id
              //     just doesn't happen to match one of them (confirmed
              //     live: this silently said "text" for a genuinely
              //     image-capable model) showed no badge at all, for ANY
              //     user's ANY model, not just one name. d.vision is
              //     `true`/`false` when the provider told us (wins,
              //     always) or `undefined`/`null` when it didn't — THAT
              //     case, and only that case, falls back to the same
              //     best-effort guess (inputsFor) the saved-models list
              //     already uses, exactly as before this fix.
              //   · "Latest" -> only when the real id string itself
              //     literally contains "latest" — a verifiable fact about
              //     the exact id that will be called, not an editorial
              //     opinion about which model is newest.
              const caps = inputsFor({ provider: creds.provider, model_id: d.id });
              const isVision = (d.vision === true || d.vision === false) ? d.vision : caps !== 'text';
              const isLatest = /latest/i.test(d.id);
              const pills = [
                d.free === true ? `<span class="mm-pill mm-pill-free">Free</span>` : '',
                d.context_window ? `<span class="mm-pill">${ctxLabel(d.context_window)}</span>` : '',
                isVision ? `<span class="mm-pill">Vision</span>` : '',
                isLatest ? `<span class="mm-pill mm-pill-accent">Latest</span>` : '',
              ].join('');
              return `
              <label class="mm-disc-row" data-i="${i}" data-vendor="${esc(vendorOf[i])}" data-vendor-norm="${esc(vendorNormOf[i])}" data-text="${esc((d.id + ' ' + (d.label || '') + ' ' + (d.extra || '')).toLowerCase())}">
                <span class="mm-cb"></span>
                <span class="mm-disc-mark" title="${esc(vendorOf[i] ? vendorDisplayName(vendorOf[i]) : provName(creds.provider))}">${discoveryRowLogo(creds, d)}</span>
                <span class="mm-disc-namewrap">
                  <span class="mm-disc-name">${esc(d.id)}</span>
                  ${hasDistinctLabel ? `<span class="mm-disc-friendly">${esc(d.label)}</span>` : ''}
                </span>
                <span class="mm-disc-pills">${pills}</span>
                <span class="mm-disc-extra">${esc(d.extra || '')}</span>
              </label>`;
            }).join('')}
          </div>
          <div class="mm-disc-actions">
            <button class="btn btn-primary btn-sm" id="mm-disc-add" disabled>Add selected</button>
            <span class="mm-discover-hint">Each becomes its own model entry sharing this credential.</span>
          </div>
        </div>`;

      const addBtn = $('#mm-disc-add');
      const syncBtn = () => {
        addBtn.disabled = view.checked.size === 0;
        addBtn.textContent = view.checked.size ? `Add ${view.checked.size} model${view.checked.size > 1 ? 's' : ''}` : 'Add selected';
      };
      // Clicking a row also mirrors that model into the top Model ID / Label
      // fields — last one clicked wins, replacing whatever was there before —
      // so Test connection (and Save, without touching "Add selected" at all)
      // works against a real discovered model instead of requiring the user
      // to hand-type an id they just saw in this exact list.
      const mirrorToTopFields = (d) => {
        const idEl = $('#mmf-model');
        if (idEl) idEl.value = d.id;
        const labelEl = $('#mmf-label');
        if (labelEl && (!labelEl.value.trim() || labelEl.value === view.autoFilledLabel)) {
          labelEl.value = d.label || d.id;
          view.autoFilledLabel = labelEl.value;
        }
        status('');
      };
      $$('.mm-disc-row', out).forEach(rowEl => rowEl.addEventListener('click', () => {
        const i = +rowEl.dataset.i;
        if (view.checked.has(i)) { view.checked.delete(i); rowEl.classList.remove('on'); }
        else { view.checked.add(i); rowEl.classList.add('on'); }
        syncBtn();
        mirrorToTopFields(found[i]);
      }));
      const applyFilters = () => {
        const q = ($('#mm-disc-filter')?.value || '').toLowerCase();
        $$('.mm-disc-row', out).forEach(r => {
          const okText = r.dataset.text.includes(q);
          const okVendor = !selectedVendor || r.dataset.vendorNorm === selectedVendor;
          r.style.display = (okText && okVendor) ? '' : 'none';
        });
      };
      $('#mm-disc-filter')?.addEventListener('input', applyFilters);
      if (showVendorFilter) bindVendorFilterPicker($('#mm-disc-vendor-btn', out), distinctVendors, (v) => { selectedVendor = v; applyFilters(); });
      addBtn.addEventListener('click', async () => {
        addBtn.disabled = true; addBtn.textContent = 'Adding…';
        let added = 0;
        for (const i of view.checked) {
          const d = found[i];
          // creds.api_key (and the AWS secret fields) hold the literal mask
          // sentinel whenever this credential came from an existing model's
          // untouched password field — cloneFrom tells save() to resolve the
          // REAL secret from that source model instead of persisting the
          // mask string itself as a bogus credential (the bug: every model
          // added this way got "__MASKED__" as its actual api_key and every
          // call to it failed auth).
          const res = await apiSave({
            label: d.label || d.id, provider: creds.provider, model_id: d.id,
            api_key: creds.api_key, base_url: creds.base_url,
            api_version: creds.api_version, extra_headers: creds.extra_headers,
            aws_access_key_id: creds.aws_access_key_id, aws_secret_access_key: creds.aws_secret_access_key,
            aws_session_token: creds.aws_session_token, aws_region: creds.aws_region,
            enabled: true, context_window: d.context_window || undefined,
          }, m.id || undefined);
          if (res?.ok !== false) added++;
        }
        await refresh();
        view = { mode: 'list' };
        renderList();
        const list = $('#mm-list');
        if (list) list.insertAdjacentHTML('afterbegin',
          `<div class="mm-flash"><svg class="ico ico-sm"><use href="#i-check"/></svg> Added ${added} model${added > 1 ? 's' : ''}</div>`);
        setTimeout(() => $('.mm-flash')?.remove(), 3500);
      });
    }

    if (view.autoDiscover) { view.autoDiscover = false; $('#mm-check')?.click(); }

    /* save / cancel / back */
    $('#mm-save')?.addEventListener('click', async () => {
      const model = gather();
      if (!model.label) model.label = model.model_id;
      const err = validate(model);
      if (err) { status(`<span class="mm-st-err"><svg class="ico ico-sm"><use href="#i-alert"/></svg> ${esc(err)}</span>`); return; }
      status(`<span class="mm-st-run">Saving…</span>`);
      try {
        const r = await apiSave(model);
        if (r?.ok === false) { status(`<span class="mm-st-err"><svg class="ico ico-sm"><use href="#i-alert"/></svg> ${esc(r.error || 'Save failed')}</span>`); return; }
        await refresh();
        view = { mode: 'list' };
        renderList();
      } catch (e) { status(`<span class="mm-st-err"><svg class="ico ico-sm"><use href="#i-alert"/></svg> ${esc(e.message)}</span>`); }
    });
    const back = () => { view = { mode: 'list' }; renderList(); };
    $('#mm-cancel')?.addEventListener('click', back);
    $('#mm-back')?.addEventListener('click', back);
  }

  /* ── Opportunistic re-sync on picker open ────────────────────────────
     Same trick as the VS extension: no polling timer anywhere. Every time
     the user opens the model picker we re-fetch /models/list, and the
     backend (_models_list_payload in http_server.py) fires the gateway
     grant sync in the background on that same call. So a revoke on the
     cloud side surfaces the next time the user opens the dropdown —
     exactly where the extension gets its "instant" feel — without ever
     hammering the gateway on a fixed interval. 8s in-memory cache stops
     rapid re-opens (e.g. accidental double-click) from double-fetching. */
  let lastFetch = 0;
  async function refreshIfStale() {
    if (Date.now() - lastFetch < 8000) return;
    lastFetch = Date.now();
    await refresh();
  }
  $('#model-chip')?.addEventListener('click', () => { refreshIfStale(); });

  // Settings search (prototype.js) reads real model names straight from
  // `db` — the SAME data this file already loads for the composer picker
  // and the Models settings page — instead of scanning rendered HTML. `db`
  // is populated at boot (see below), well before Settings is ever opened,
  // so this is instantly correct without any background "prewarm" pass.
  window.__kryexModelsSearchLabels = () => db.models.map(m => m.label || m.model_id || m.id).filter(Boolean);
  // Gate for model-usage-ledger.js's extra context-breakdown call (see
  // stream.js's 'done' handler) — true only for a model configured with
  // your own provider key, false for Kryex-managed (already tracked
  // server-side, never needs the extra request), null if the id isn't
  // recognized at all (e.g. this event raced db loading).
  window.__kryexIsLocalModel = (modelId) => {
    const m = db.models.find(x => x.id === modelId);
    return m ? !m.kryex_managed : null;
  };

  /* ═══ Boot ════════════════════════════════════════════════════════════ */
  if (HAS_HOST) window.addEventListener('kryex:backend-ready', refresh);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh);
  else refresh();
})();
