import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import * as I from "@/components/Icons";
import * as B from "@/components/BrandIcons";
import DocsPageHead from "@/components/DocsPageHead";
import DocsCaseStudy from "@/components/DocsCaseStudy";

export const metadata: Metadata = pageMeta({
  title: "Bring Your Own Model (BYOM): Providers and Security — Kryex Docs",
  description:
    "Bring your own model (BYOM) to Kryex: 20+ providers with your own API keys, your company's OpenAI-compatible endpoint, or fully local models with Ollama or LM Studio, and how credentials are kept secure.",
  path: "/docs/en/bring-your-own-model",
  kicker: "Docs",
});

/* Product doc §9 — real providers only, and what each one actually
   requires to configure. Not a feature toggle: BYOM is the foundation
   the whole gateway and context system is designed around. */
const PROVIDERS = [
  { label: "Anthropic", Logo: B.Anthropic, note: "Native API or Azure AI Foundry", key: "API key" },
  { label: "OpenAI", Logo: B.OpenAI, note: "Hosted API", key: "API key" },
  { label: "Azure OpenAI", Logo: B.Azure, note: "Hosted, Azure-native", key: "API key" },
  { label: "Mistral", Logo: B.MistralAI, note: "Hosted API", key: "API key" },
  { label: "Google Gemini", Logo: B.GoogleGemini, note: "Hosted API", key: "API key" },
  { label: "Amazon Bedrock", Logo: B.AWS, note: "For teams standardizing on AWS-hosted foundation models", key: "AWS access/secret + region" },
  { label: "Ollama", Logo: B.Ollama, note: "Fully local inference", key: "None — no external auth" },
  { label: "LM Studio", Logo: I.Server, note: "Fully local inference", key: "None — no external auth" },
];

export default function BringYourOwnModel() {
  return (
    <>
      <DocsPageHead
        icon={I.Brain}
        kicker="Bring Your Own Model"
        title="No lock-in, by construction."
        lede="The customer already pays their model provider directly — BYOM isn't a feature toggle bolted onto a single-provider product, it's the foundation the whole gateway and context system is designed around."
      />

      <h2 id="supported-providers">Supported providers today</h2>
      <p>
        Each model a customer configures is validated against what that provider actually
        requires — nothing generic, nothing assumed.
      </p>
      <div className="docs-role-grid">
        {PROVIDERS.map((p) => (
          <div className="docs-role" key={p.label}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ width: 16, height: 16, display: "inline-flex", color: "var(--text-2)" }}>
                <p.Logo className="ico ico-sm" />
              </span>
              {p.label}
            </h3>
            <p>
              {p.note} — requires <strong>{p.key}</strong>.
            </p>
          </div>
        ))}
      </div>

      <h2 id="fully-local">Fully local, for the most security-conscious customers</h2>
      <p>
        Ollama and LM Studio deliberately require <strong>no key at all</strong> — they run
        entirely on the customer&apos;s own machine or network with no external authentication by
        convention. This is the concrete form of &ldquo;your data never leaves your walls&rdquo;
        taken to its logical end: a fully local model, talking to a fully local agent, with zero
        network egress required for inference at all. For deployments requiring full air-gap
        operation, this is what makes it possible without any external network call, model
        inference included.
      </p>

      <h2 id="credentials">Credentials, masked and never re-exposed</h2>
      <p>
        Secrets are never displayed once saved — every provider&apos;s credential is masked in the
        configuration UI, with only the shape needed to recognize which key is which (a trailing
        few characters) ever shown again. A model can be edited — endpoint, label, default
        settings — without ever having to re-enter or expose the secret that&apos;s already on
        file.
      </p>

      <h2 id="wire-format">Switching providers is a config change, not a rewrite</h2>
      <p>
        Switching a model between providers requires no code change anywhere else in the system —
        the agent&apos;s tool-calling format is translated live between the OpenAI-style wire
        format the client always speaks and whatever the upstream provider actually needs,
        including full, faithful translation of tool-calling and streaming semantics between
        OpenAI&apos;s and Anthropic&apos;s incompatible formats.
      </p>

      <DocsCaseStudy
        title="When an environment allows zero network egress, even for inference"
        problem="An air-gapped or heavily regulated environment can't send a single packet to an external model provider — but almost every AI coding tool assumes a hosted API is available, making it structurally unusable in that environment no matter how good its policy engine is."
        solution="Ollama and LM Studio require no key at all, and run entirely on the customer's own machine or network with no external authentication by convention — a fully local model, talking to a fully local agent, with zero network egress required for inference."
        example="How it works in an air-gapped setup: Kryex is pointed at a local Ollama instance instead of a hosted provider. No model call — and therefore no source code, no prompt, no completion — leaves the network boundary, because there's no network path for it to leave on."
        impact="Full air-gap operation is possible without waiting on a special 'air-gap edition' — it's the same product, configured to a provider that never needed the internet in the first place."
      />

      <div className="docs-callout">
        <I.Check className="ico" />
        <p>
          A fully self-hosted, BYOM-only deployment is a first-class, fully supported
          configuration, not a degraded fallback. Kryex Server&apos;s own hosted{" "}
          <Link href="/docs/en/model-gateway">Model Gateway</Link> (a curated model pool) is
          additive for teams that want a managed, no-setup option — never mandatory.
        </p>
      </div>
    </>
  );
}
