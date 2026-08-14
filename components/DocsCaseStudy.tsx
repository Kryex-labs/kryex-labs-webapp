import type { ReactNode } from "react";

type Props = {
  title: string;
  problem: ReactNode;
  solution: ReactNode;
  impact: ReactNode;
  example?: ReactNode;
};

/* One consistent shape for "here's a real capability, not a bullet" —
   problem it exists to fix, how Kryex actually solves it, an optional
   concrete example, and the resulting impact. Used wherever a guide
   needs to go deeper than a paragraph without inventing a new layout
   per page. */
export default function DocsCaseStudy({ title, problem, solution, impact, example }: Props) {
  return (
    <div className="docs-case">
      <h3 className="docs-case-title">{title}</h3>
      <div className="docs-case-part">
        <span className="docs-case-label problem">The problem</span>
        <p>{problem}</p>
      </div>
      <div className="docs-case-part">
        <span className="docs-case-label solution">How Kryex solves it</span>
        <p>{solution}</p>
      </div>
      {example && (
        <div className="docs-case-part">
          <span className="docs-case-label example">Example</span>
          <p>{example}</p>
        </div>
      )}
      <div className="docs-case-part">
        <span className="docs-case-label impact">The impact</span>
        <p>{impact}</p>
      </div>
    </div>
  );
}
