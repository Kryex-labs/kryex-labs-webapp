"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import * as I from "./Icons";
import * as BI from "./BrandIcons";
import { useReducedMotion } from "./useReveal";
import ThemeSwitch from "./ThemeSwitch";
import { DOC_CATEGORIES } from "@/lib/docs-nav";
import { BUSINESS, SELLER } from "@/lib/business";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

/* Shared across every route. Structured like Kong's footer — its own
   distinct section, a real link grid, and a giant wordmark band.

   The wordmark stays dim/low-contrast at rest — a resting, low-angle
   3D extrusion (real CSS, a stepped text-shadow stack, not a baked
   image) — and only comes alive as it scrolls through the viewport:
   light travels left-to-right across the letters as the band enters,
   the whole word reaches full brightness while centered, then dims
   back down as it leaves. Both the sweep position and the brightness
   are tied directly to scroll PROGRESS through the band (scrub, not a
   fixed-duration tween), so it tracks the scrollbar exactly rather
   than animating on its own. Gated behind prefers-reduced-motion per
   the animate skill's hard rules — reduced users get it permanently at
   full brightness, fully legible, never mid-sweep. */
const EXTRUDE_STEPS = 40;
const BEVEL_LIGHT = "color-mix(in srgb, var(--accent-hover) 70%, #fff 30%)";
const BEVEL_DARK = "color-mix(in srgb, var(--accent) 20%, #000 80%)";
const EXTRUSION_SHADOW = Array.from({ length: EXTRUDE_STEPS }, (_, i) => {
  const t = i / (EXTRUDE_STEPS - 1);
  const dx = ((i + 1) * 0.0032).toFixed(4);
  const dy = ((i + 1) * 0.005).toFixed(4);
  const color = `color-mix(in srgb, ${BEVEL_DARK} ${(t * 100).toFixed(1)}%, ${BEVEL_LIGHT} ${(100 - t * 100).toFixed(1)}%)`;
  return `${dx}em ${dy}em 0 ${color}`;
}).join(", ");

export default function Footer() {
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);
  const wordmarkRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (reduced || !bandRef.current || !wordmarkRef.current) return;

    /* illum holds at full brightness for a real plateau (progress 0.35–0.65)
       instead of a single instant peak, and the sweep travels a wide
       enough range that its wash — now broad enough to cover both words
       at once (see the gradient stops in site.css) — sits over the full
       "Kryex Labs" string for that whole plateau, not just "Kryex". */
    const illumFor = (p: number) => {
      const d = Math.abs(p - 0.5);
      if (d <= 0.15) return 1;
      return gsap.utils.clamp(0, 1, 1 - (d - 0.15) / 0.35);
    };

    const ctx = gsap.context(() => {
      const el = wordmarkRef.current!;
      const apply = (sweep: number, illum: number) => {
        el.style.setProperty("--sweep", `${sweep.toFixed(2)}%`);
        el.style.setProperty("--illum", illum.toFixed(3));
      };

      const st = ScrollTrigger.create({
        trigger: bandRef.current,
        start: "top bottom",
        end: "bottom top",
        scrub: 0.5,
        onUpdate: (self) => {
          const p = self.progress; // 0 entering → 0.5 centered → 1 leaving
          apply(-15 + p * 130, illumFor(p));
        },
      });

      apply(-15 + st.progress * 130, illumFor(st.progress));

      return () => st.kill();
    }, rootRef);

    return () => ctx.revert();
  }, [reduced]);

  return (
    <footer className="foot" ref={rootRef}>
      <div className="foot-links">
        <div className="wrap foot-links-grid">
          <div className="foot-col foot-col-brand">
            <Link className="foot-brand" href="/">
              <I.KryexMark className="foot-brand-mark" />
              Kryex Labs
            </Link>
            <p className="foot-tag">
              The secure AI coding agent for regulated enterprises — self-hosted in your VPC or
              fully air-gapped.
            </p>
            <div className="foot-social">
              <a
                className="foot-social-icon"
                href="https://www.linkedin.com/company/kryex-labs"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
              >
                <BI.LinkedIn className="ico" />
              </a>
              <span className="foot-social-icon" role="img" aria-label="X (Twitter)">
                <BI.XTwitter className="ico" />
              </span>
              <span className="foot-social-icon" role="img" aria-label="YouTube">
                <BI.YouTube className="ico" />
              </span>
              <a
                className="foot-social-icon"
                href="https://github.com/Kryex-labs"
                target="_blank"
                rel="me noopener noreferrer"
                aria-label="Kryex Labs on GitHub"
              >
                <BI.GitHub className="ico" />
              </a>
            </div>
          </div>

          <div className="foot-col">
            <h3>Product</h3>
            <ul>
              <li><Link href="/kryex-code">Kryex Code</Link></li>
              <li><Link href="/web">Kryex Code on the web</Link></li>
              <li><Link href="/kryex-admin">Kryex Admin</Link></li>
              <li><Link href="/enterprise#system-architecture">Architecture</Link></li>
              <li><Link href="/enterprise#deployment">Deployment</Link></li>
              <li><Link href="/security">Security</Link></li>
              <li><Link href="/security/review">Security review</Link></li>
              <li><Link href="/docs/en/mcp-connectors">MCP connectors</Link></li>
              <li><Link href="/download">Download</Link></li>
              <li><Link href="/demo">Request a demo</Link></li>
            </ul>
          </div>

          <div className="foot-col">
            <h3>Documentation</h3>
            <ul>
              {DOC_CATEGORIES.map((c) => (
                <li key={c.id}>
                  <Link href={`/docs/en/${c.pages[0].slug}`}>{c.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="foot-col">
            <h3>Guides</h3>
            <ul>
              <li><Link href="/faq">FAQ</Link></li>
              <li><Link href="/ai-coding-agent-governance">Coding agent governance</Link></li>
              <li><Link href="/ai-agent-policy-enforcement">AI agent policy enforcement</Link></li>
              <li><Link href="/air-gapped-ai-coding-agent">Air-gapped AI coding agent</Link></li>
              <li><Link href="/on-premise-ai-coding-assistant">On-premise AI coding assistant</Link></li>
              <li><Link href="/mcp-server-security">MCP server security</Link></li>
              <li><Link href="/shadow-ai-coding-agents">Shadow AI coding agents</Link></li>
            </ul>
          </div>

          <div className="foot-col">
            <h3>Company</h3>
            <ul>
              <li><Link href="/about">About</Link></li>
              <li><Link href="/contact">Contact</Link></li>
              <li><Link href="/pricing">Pricing</Link></li>
              <li><Link href="/careers">Careers</Link></li>
              <li><Link href="/blog">Blog</Link></li>
              <li><Link href="/status">Status</Link></li>
            </ul>
          </div>

          <div className="foot-col">
            <h3>Legal</h3>
            <ul>
              <li><Link href="/privacy">Privacy Policy</Link></li>
              <li><Link href="/terms">Terms of Service</Link></li>
              <li><Link href="/refunds">Cancellation &amp; Refunds</Link></li>
              <li><Link href="/shipping">Shipping &amp; Delivery</Link></li>
              <li><Link href="/legal/eula">License Agreement</Link></li>
              <li><Link href="/security/disclosure">Security Disclosure</Link></li>
            </ul>
          </div>
        </div>
      </div>

      <div className="foot-wordmark-band" ref={bandRef}>
        <div className="foot-wordmark-stage">
          <div className="foot-wordmark" ref={wordmarkRef}>
            <span className="foot-wordmark-extrude" aria-hidden="true" style={{ textShadow: EXTRUSION_SHADOW }}>
              Kryex Labs
            </span>
            <span className="foot-wordmark-face">Kryex Labs</span>
          </div>
        </div>
      </div>

      <div className="foot-bottom">
        <div className="wrap foot-bottom-inner">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/kryex-logo.png" alt="Kryex Labs" className="foot-bottom-logo" width={760} height={232} loading="lazy" decoding="async" />
          <div className="foot-bottom-meta">
            <address className="foot-business">
              <span className="foot-business-name">{SELLER.entity}</span>
              {SELLER.address ? <span>{SELLER.address}</span> : null}
              <span>
                {SELLER.phone ? (
                  <>
                    Phone: <a href={BUSINESS.phoneHref}>{SELLER.phone}</a>
                    {" · "}
                  </>
                ) : null}
                Email: <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a>
              </span>
            </address>
            <p className="foot-legal">
              All product names, logos, and brands are property of their respective owners.
              Company, product, and service names used on this website are for identification
              purposes only.
            </p>
          </div>
          <ThemeSwitch />
        </div>
      </div>
    </footer>
  );
}
