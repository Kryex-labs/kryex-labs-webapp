/* ═══════════════════════════════════════════════════════════════════════
   Who sells Kryex Pass, and the numbers the policy pages promise. One
   place, so Terms, Refunds, Shipping, Contact, Privacy and Pricing never
   disagree. Razorpay's reviewer reads these pages against the KYC: the
   legal name must be EXACTLY the name on the PAN used for the Razorpay
   account, and the address one Razorpay can verify.

   The pages describe the business as "Kryex Labs" and, once filled in,
   name the person who operates it. Keep every statement true: never call
   it a company, "Pvt Ltd" or "LLP", and never say prices include GST.
   ═══════════════════════════════════════════════════════════════════════ */

export const BUSINESS = {
  brand: "Kryex Labs",
  /* FILL IN before submitting Razorpay activation: the name exactly as on the PAN used for KYC. */
  legalName: "Deepak Khimavath B B",
  /* The postal address Razorpay verifies (KYC). */
  address: "Belenahalli Tandya, Belenahalli Post, Tarikere, Chikkamagaluru, Karnataka 577228, India",
  city: "Chikkamagaluru, Karnataka",
  phone: "+91 72042 09095",
  phoneHref: "tel:+917204209095",
  email: "support@kryexlabs.com",
  grievanceOfficer: "Deepak Khimavath B B",
  grievanceTitle: "Grievance Officer",
  /* Commitments the pages make. */
  replyHours: 48,          // every support, payment or grievance email is answered within this many hours
  refundStartDays: 5,      // an approved refund is initiated within this many business days
  deliveryHours: 24,       // credit not on the account by then: credited by hand or refunded in full
  linkMinutes: 16,         // an unpaid payment link expires after this many minutes (app/kryex_pass.py LINK_MINUTES)
  updated: "21 December 2026",
} as const;

/* What the pages print about the seller. A detail still holding its "[...]" placeholder is left
   out rather than shown in brackets, so the pages can go live before every detail is filled in.
   Razorpay's activation review needs the name, address and phone: fill them in BUSINESS before
   submitting the account for activation. */
const has = (v: string) => v.trim() !== "" && !v.trim().startsWith("[");
const sellerName = has(BUSINESS.legalName) ? BUSINESS.legalName : null;
export const SELLER = {
  name: sellerName,
  /* "Kryex Labs, operated by Jane Doe" */
  entity: sellerName ? `${BUSINESS.brand}, operated by ${sellerName}` : BUSINESS.brand,
  address: has(BUSINESS.address) ? BUSINESS.address : null,
  phone: has(BUSINESS.phone) ? BUSINESS.phone : null,
  officer: has(BUSINESS.grievanceOfficer) ? BUSINESS.grievanceOfficer : null,
  courts: has(BUSINESS.city) ? `the courts at ${BUSINESS.city}, India` : "the competent courts in India",
};

/* The packs (the same three the cloud sells: app/kryex_pass.py PACKS, including `parts`).
   The card price is the TOTAL the buyer pays, with its breakdown printed under it. Never show a smaller
   figure and add fees at checkout: that is drip pricing, a banned dark pattern under India's CCPA
   guidelines, and Razorpay's reviewer checks that the site matches the amount charged. Since the $12 prices
   (2026-12-11) there is no fee line: $12 buys $12 of credit, the $2 of Claude paying for payment and currency
   fees. A fee, if one ever comes back, is ours, never called tax (Kryex Labs isn't GST-registered and charges
   no GST). */
const FEE = "Payment and currency fees";
/* The Claude bonus is shown as its own line, a minus on the price: the buyer sees the full $10 of
   credit for Claude models they get and the $5 we take off, not a blended "$5 credit" row. */
const CLAUDE = { label: "Credit for Claude models", usd: 10 };
const BONUS = { label: "Claude bonus", usd: -5, bonus: true };
/* How many models the pass's $10 covers -- a number Kryex really gives (Deepak 2026-12-11: "don't fake"): 314 on
   2026-12-11, one per model however many providers or resellers serve it, Claude not among them (Claude runs on the Claude
   credit). The cloud says the same (app/kryex_pass.py MODELS). */
export const PASS_MODELS = "300+ models";
export const PASS_PACKS = [
  {
    id: "pass",
    name: "Kryex Pass",
    gets: `$10 of credit for ${PASS_MODELS} (GPT, Gemini, DeepSeek, Kimi, GLM, Qwen and more), plus $2 for Claude models`,
    parts: [
      { label: `Credit for ${PASS_MODELS}`, usd: 10 },
      { label: "Credit for Claude models", usd: 2 },
    ],
  },
  {
    id: "pass_claude",
    name: "Kryex Pass + Claude models",
    gets: `$10 for ${PASS_MODELS}, plus $12 of credit for Claude models ($2 with the pass + $5 paid + $5 bonus)`,
    parts: [{ label: `Credit for ${PASS_MODELS}`, usd: 10 }, { label: "Credit for Claude models", usd: 12 }, BONUS],
  },
  {
    id: "claude",
    name: "Claude models credit",
    gets: "$10 of credit for Claude models ($5 paid + $5 bonus), added to a Kryex Pass you already have",
    parts: [CLAUDE, BONUS],
  },
] as const;

/* What a pack costs in total: always the sum of its parts, so the two can never disagree. */
export const packTotal = (p: { parts: readonly { usd: number }[] }) => p.parts.reduce((s, x) => s + x.usd, 0);
export const usd = (v: number) => `${v < 0 ? "\u2212" : ""}$${Math.abs(v).toFixed(2)}`;
/* What the buyer gets in credit: every part that isn't the fee or the bonus. */
export const packCredit = (p: { parts: readonly { label: string; usd: number }[] }) =>
  p.parts.filter((x) => x.usd > 0 && x.label !== FEE).reduce((s, x) => s + x.usd, 0);
