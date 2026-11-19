import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import localFont from "next/font/local";
import "./globals.css";
import "./window.css";
import "./site.css";
import "./theme.css";
import KrixProvider from "@/components/Krix";
import RouteScrollRefresh from "@/components/RouteScrollRefresh";
import AnalyticsConsent from "@/components/AnalyticsConsent";
import VisitTracker from "@/components/VisitTracker";

/* The three typefaces, self-hosted (app/fonts/, the Latin variable files from Google Fonts). They used to
   be fetched from Google at build time by next/font/google; on 15 Nov 2026 Google started answering
   Vercel's build machines with font URLs next/font can't parse, and every deploy failed. Same fonts,
   same weights, same CSS variables -- and a build no longer depends on Google. */

/* Marketing voice — precise, engineered, deliberately not the product's UI
   face. Instrument Sans carries the headlines only. */
const instrument = localFont({
  src: "./fonts/instrument-sans-latin.woff2",
  weight: "400 700",
  variable: "--font-instrument",
  display: "swap",
});

/* Product voice — Inter and JetBrains Mono are what Kryex Code actually
   renders, so the embedded frame stays true to the app. */
const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  weight: "400 700",
  variable: "--font-inter",
  display: "swap",
});

const jetbrains = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  weight: "400 700",
  variable: "--font-jetbrains",
  display: "swap",
});

const BASE_URL = "https://www.kryexlabs.com";
const TITLE = "Kryex — own your software development lifecycle";
const DESCRIPTION =
  "Kryex Code plans, writes, and runs real work inside your own infrastructure. Every action is authorized against a live grant before it runs, not after.";

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  /* Plain string, not a title template — every page already sets its own
     complete title ("About — Kryex Labs", "X — Kryex Docs", ...), so a
     "%s | Kryex Labs" template would double the suffix on every one of
     them instead of composing with it. */
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "secure AI coding agent",
    "self-hosted AI infrastructure",
    "autonomous AI developers",
    "agentic AI security",
    "AI agent governance",
    "air-gapped AI deployment",
    "AI policy enforcement",
    "enterprise AI engineering",
    "AI audit trail",
    "bring your own model",
    "Kryex Labs",
  ],
  authors: [{ name: "Deepak Khimavath", url: BASE_URL }],
  creator: "Deepak Khimavath",
  publisher: "Kryex Labs",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Kryex Labs",
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
  /* Same domain, same Search Console property as the agency site this
     deploy replaces — carrying the existing verification token forward
     so ownership stays verified instead of resetting on deploy. */
  verification: {
    google: "FZhjup5Cj378d_8SvhLox_tBdlfsa_lyuPE5itHicPY",
  },
};

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Kryex Labs",
  url: BASE_URL,
  alternateName: "Kryex",
  logo: `${BASE_URL}/kryex-logo.png`,
  foundingDate: "2026",
  description:
    "Kryex Labs is an enterprise software company that builds Kryex, the governed, self-hosted AI coding agent. Kryex Code is the desktop coding agent, Kryex Server authorizes every action before it runs, and Kryex Admin is the admin console for Kryex Code.",
  slogan: "The secure AI coding agent for the enterprise.",
  knowsAbout: ["AI coding agents", "AI agent governance", "Self-hosted AI", "Air-gapped deployment", "Model Context Protocol (MCP)", "Policy enforcement", "Audit logging"],
  founder: [
    {
      "@type": "Person",
      name: "Deepak Khimavath",
      jobTitle: "Founder & Co-CEO, CTO",
    },
    {
      "@type": "Person",
      name: "Pranav Anurag",
      jobTitle: "Founder & Co-CEO, CSO",
      sameAs: ["https://www.linkedin.com/in/pranav-anurag-4a6a01210/"],
    },
  ],
  contactPoint: {
    "@type": "ContactPoint",
    email: "support@kryexlabs.com",
    contactType: "customer service",
    availableLanguage: "English",
  },
  sameAs: ["https://www.linkedin.com/company/kryex-labs", "https://github.com/Kryex-labs"],
};

const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Kryex Labs",
  url: BASE_URL,
  description: DESCRIPTION,
};

const softwareSchema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Kryex Code",
  applicationCategory: "DeveloperApplication",
  url: `${BASE_URL}/kryex-code`,
  downloadUrl: `${BASE_URL}/download`,
  operatingSystem: "Windows, macOS, Web browser",
  sameAs: ["https://app.kryexlabs.com/"],
  description: "The coding agent for regulated enterprises — plans, writes, and runs real work self-hosted in your own infrastructure, with every action authorized against a live grant before it executes.",
  provider: {
    "@type": "Organization",
    name: "Kryex Labs",
    url: BASE_URL,
  },
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
    url: `${BASE_URL}/pricing`,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    /* The font variables must live on <html>, not <body>: globals.css builds
       --font-display/--font-ui on :root, and a var() is substituted where it
       is DECLARED. Declared on :root while --font-instrument only existed on
       body, every alias resolved to nothing and the page fell back to serif. */
    <html
      lang="en"
      data-theme="dark"
      className={`${instrument.variable} ${inter.variable} ${jetbrains.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Applied before paint so a light-theme visitor never sees a dark flash. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('kryex-theme');if(!t){t=window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';}document.documentElement.setAttribute('data-theme',t);}catch(e){}`,
          }}
        />
      </head>
      <body>
        <RouteScrollRefresh />
        <KrixProvider>{children}</KrixProvider>
        <script
          id="schema-organization"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <script
          id="schema-website"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
        <script
          id="schema-software"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareSchema) }}
        />
        <Analytics />
        <AnalyticsConsent />
        <VisitTracker />
      </body>
    </html>
  );
}
