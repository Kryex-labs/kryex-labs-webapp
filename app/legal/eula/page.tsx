import type { Metadata } from "next";
import Link from "next/link";
import "../../legal.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";
import * as I from "@/components/Icons";
import { loadEula } from "@/lib/eula";

export const metadata: Metadata = {
  title: "End User License Agreement — Kryex Labs",
  description: "The End User License Agreement for Kryex Code, the Kryex desktop app.",
  alternates: { canonical: "https://www.kryexlabs.com/legal/eula" },
  openGraph: { type: "website", url: "https://www.kryexlabs.com/legal/eula" },
};

export default function EulaPage() {
  const blocks = loadEula();

  return (
    <>
      <Nav />
      <main id="page-content">
        <article className="eula">
          <div className="wrap">
            <div className="eula-inner">
              <span className="eula-eyebrow">Legal</span>

              {blocks.map((b, i) => {
                switch (b.type) {
                  case "title":
                    return <h1 key={i} className="eula-title">{b.text}</h1>;
                  case "meta":
                    return (
                      <div key={i}>
                        <p className="eula-meta">
                          {b.lines.map((l) => (
                            <span key={l}>{l}</span>
                          ))}
                        </p>
                        <div className="eula-draft">
                          <I.Alert className="ico" />
                          <p>
                            <strong>Draft.</strong> This agreement has not yet been reviewed by
                            legal counsel and may change.
                          </p>
                        </div>
                      </div>
                    );
                  case "heading":
                    return <h2 key={i}>{b.text}</h2>;
                  case "list":
                    return (
                      <ol key={i} className="eula-list">
                        {b.items.map((it) => (
                          <li key={it.label}>
                            <span className="eula-list-label">{it.label}</span>
                            <span>{it.text}</span>
                          </li>
                        ))}
                      </ol>
                    );
                  default:
                    return <p key={i}>{b.text}</p>;
                }
              })}

              <p className="eula-back">
                <Link href="/download">
                  <I.ArrowLeft className="ico" /> Back to the Windows download
                </Link>
              </p>
            </div>
          </div>
        </article>
      </main>
      <Footer />
      <AskAssistant pageLabel="License Agreement" />
    </>
  );
}
