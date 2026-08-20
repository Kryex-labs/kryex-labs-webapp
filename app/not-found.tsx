import Link from "next/link";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import * as I from "@/components/Icons";

/* Next's App Router convention: this replaces the framework's bare
   default whenever a route doesn't resolve — same Nav/Footer chrome as
   every real page, not a dead end in unstyled system type. The copy
   leans on the product's own vocabulary (a route that isn't granted)
   rather than a generic "oops" — on-brand, not cute. */
export default function NotFound() {
  return (
    <>
      <Nav />
      <main id="page-content">
        <section className="notfound">
          <div className="wrap notfound-inner">
            <span className="notfound-glyph">
              <I.Shield className="ico" />
            </span>
            <span className="eyebrow">404</span>
            <h1>This route isn&apos;t granted.</h1>
            <p>
              The page you&apos;re looking for doesn&apos;t exist, or the link that brought you
              here is out of date.
            </p>
            <div className="notfound-actions">
              <Link className="btn btn-primary" href="/">
                Back to home
              </Link>
              <Link className="btn btn-outline" href="/docs/en/getting-started">
                Read the docs
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
