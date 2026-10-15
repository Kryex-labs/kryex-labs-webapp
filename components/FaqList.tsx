import Link from "next/link";
import * as I from "@/components/Icons";
import type { Faq } from "@/lib/faq";

/* Ruled Q&A list on native <details>: opens without JavaScript, and the
   answers are in the HTML for crawlers whether a panel is open or not. */
export default function FaqList({ items, openFirst = false }: { items: Faq[]; openFirst?: boolean }) {
  return (
    <div className="gd-faq">
      {items.map((f, i) => (
        <details className="gd-q" key={f.q} open={openFirst && i === 0}>
          <summary>{f.q}</summary>
          <div className="gd-a">
            <p>{f.a}</p>
            {f.link && (
              <Link className="gd-a-link" href={f.link.href}>
                {f.link.label} <I.ArrowRight className="ico" />
              </Link>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}

export function faqSchema(items: Faq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}
