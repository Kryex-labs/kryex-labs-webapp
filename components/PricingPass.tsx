import Link from "next/link";
import * as I from "./Icons";
import { BUSINESS, PASS_PACKS, packCredit, packTotal, usd } from "@/lib/business";

/* Kryex Pass on the pricing page: the three packs the cloud sells
   (lib/business.ts PASS_PACKS = app/kryex_pass.py PACKS), with how payment
   works and links to the policies Razorpay's reviewer looks for. The big
   price is the total the buyer pays, and its breakdown sits right under it:
   nothing is added at checkout. Prices are in dollars; the rupee amount is
   worked out live at checkout, so no rupee figure is printed here (it would
   be stale by tomorrow). */
export default function PricingPass() {
  return (
    <section className="pricing-pass" id="kryex-pass">
      <div className="wrap">
        <div className="pricing-pass-head">
          <span className="pricing-tier">Kryex Pass</span>
          <h2>Prepaid credit for models in Kryex</h2>
          <p>
            Pay once. Use it on any of 500+ models in the Kryex app, at each model&apos;s own price. No API keys, and no
            account with each provider. It never expires.
          </p>
        </div>

        <div className="pricing-pass-cards">
          {PASS_PACKS.map((p) => {
            const total = packTotal(p);
            const credit = packCredit(p);
            return (
              <div className="pricing-card" key={p.id}>
                <span className="pricing-tier">{p.id === "claude" ? "Add-on" : "One payment"}</span>
                <h3>{p.name}</h3>
                <div className="pricing-price">
                  <span className="pricing-price-amount">${total}</span>
                  <span className="pricing-price-period">once, total</span>
                </div>
                <p className="pricing-card-sub">{p.gets}.</p>
                <dl className="pricing-pass-parts" aria-label={`What the ${usd(total)} is made of`}>
                  {p.parts.map((x) => (
                    <div key={x.label} className={"bonus" in x ? "pricing-pass-bonus" : undefined}>
                      <dt>{x.label}</dt>
                      <dd>{usd(x.usd)}</dd>
                    </div>
                  ))}
                  <div className="pricing-pass-total">
                    <dt>You pay</dt>
                    <dd>{usd(total)}</dd>
                  </div>
                  {credit > total ? (
                    <div className="pricing-pass-gets">
                      <dt>You get</dt>
                      <dd>{usd(credit)} of credit</dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            );
          })}
        </div>

        <div className="pricing-note">
          <span className="pricing-note-ico">
            <I.Info className="ico" />
          </span>
          <p>
            <strong>How you pay</strong>
            <br />
            The price on each card is the whole price. Nothing is added at checkout, and no tax is charged: Kryex Labs
            isn&apos;t registered for GST. In India you pay in rupees, at the live exchange rate when you go to pay, with
            UPI, cards or netbanking. Outside India you pay with PayPal, which shows the same price in your own currency;
            PayPal or your bank may add its own currency charge. Payments are processed by Razorpay. Credit reaches your
            Kryex account within moments. Bought by mistake? Untouched credit is refunded within {BUSINESS.refundHours}{" "}
            hours of buying.
          </p>
          <span className="pricing-pass-links">
            <Link href="/refunds">Refunds</Link>
            <Link href="/shipping">Delivery</Link>
            <Link href="/terms#kryex-pass">Terms</Link>
          </span>
        </div>
      </div>
    </section>
  );
}
