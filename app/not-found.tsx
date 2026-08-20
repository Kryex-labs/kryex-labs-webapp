import Link from "next/link";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import NotFoundGlyph from "@/components/NotFoundGlyph";

/* Next's App Router convention: this replaces the framework's bare
   default whenever a route doesn't resolve — same Nav/Footer chrome as
   every real page, not a dead end in unstyled system type. The copy
   leans on the product's own vocabulary (a route that isn't granted)
   rather than a generic "oops" — on-brand, not cute. The 404 numeral
   (NotFoundGlyph) is this page's one distinct flourish: real CSS 3D,
   tilts with the pointer since there's no scroll on a page this short. */
export default function NotFound() {
  return (
    <>
      <Nav />
      <main id="page-content">
        <section className="notfound">
          <div className="wrap">
            <NotFoundGlyph />
          </div>
          <div className="wrap notfound-inner">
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
