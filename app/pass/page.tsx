import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import "./pass.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import KryexPass from "@/components/KryexPass";

/* Kryex Pass (coming soon): one pass for every model in Kryex Code, and its
   waitlist (app/api/pass-waitlist). No prices or terms anywhere — none are
   set yet. Individual edition (lib/edition.ts). */
export const metadata: Metadata = pageMeta({
  title: "Kryex Pass — One Pass, Any Model, No Markup | Kryex",
  description:
    "Kryex Pass is coming: pay Kryex once and use Claude, GPT, Gemini, Kimi, DeepSeek, GLM and more inside Kryex Code. No API keys, no account with each provider, one bill. Join the waitlist.",
  path: "/pass",
  card: "One pass. Any model. No markup.",
  kicker: "Kryex Pass",
});

export default function PassPage() {
  return (
    <>
      <Nav />
      <main id="page-content">
        <KryexPass />
      </main>
      <Footer />
    </>
  );
}
