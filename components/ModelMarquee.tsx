import * as BI from "./BrandIcons";

/* "Bring your own model" strip under the hero — the providers Kryex can
   point at, scrolling slowly in a loop. The list is rendered twice so the
   CSS marquee (site.css, .models-row) can translate by exactly half its
   width and wrap seamlessly; the second copy is aria-hidden. Hover pauses
   it; reduced motion shows a static, wrapped row instead. */
const MODELS: { name: string; Icon: (p: { className?: string }) => React.ReactElement }[] = [
  { name: "Anthropic", Icon: BI.Anthropic },
  { name: "OpenAI", Icon: BI.OpenAI },
  { name: "Gemini", Icon: BI.GoogleGemini },
  { name: "Mistral", Icon: BI.MistralAI },
  { name: "Llama", Icon: BI.Meta },
  { name: "DeepSeek", Icon: BI.DeepSeek },
  { name: "Moonshot", Icon: BI.MoonshotAI },
  { name: "AWS Bedrock", Icon: BI.AWS },
  { name: "Azure AI Foundry", Icon: BI.Azure },
];

export default function ModelMarquee() {
  return (
    <section className="models" aria-label="Compatible model providers">
      <div className="wrap">
        <div className="models-head">
          <span className="models-kicker">Bring your own model</span>
          <p className="models-label">Bring the model you already trust — through your own endpoint or gateway</p>
        </div>
        <div className="models-track">
          <div className="models-row">
            {[...MODELS, ...MODELS].map((m, i) => (
              <span className="models-item" key={`${m.name}-${i}`} aria-hidden={i >= MODELS.length}>
                <m.Icon className="models-ico" />
                {m.name}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
