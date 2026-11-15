/* ═══════════════════════════════════════════════════════════════════════
   Home (Individual): what engineers at Takumi said after using Kryex Code.
   Their own words from the handwritten feedback (14 Nov 2026), lightly
   tidied for grammar only — no model names, nothing added. Names and roles
   as the founders gave them. Flat and typographic: no stars, no photos. ═ */

const PEOPLE = {
  lead: {
    quote: "Kryex has been my software architect.",
    more: "It took care of the software components and interfaces for our VCU platform, end to end.",
    name: "Prasanna",
    role: "Systems Engineer",
  },
  rest: [
    {
      quote: "The model integration worked very well, and so did the sub-agents and orchestration. Every set of rules was helpful.",
      name: "Sanjay",
      role: "Full-stack Developer",
    },
    {
      quote: "I used it mostly for coding tasks, and it performed very well. Next, I'm going to use it for research too.",
      name: "Jeni",
      role: "Full-stack Developer",
    },
  ],
};

function Who({ name, role }: { name: string; role: string }) {
  return (
    <figcaption className="tm-who">
      <span className="tm-name">{name}</span>
      <span className="tm-role">
        {role} ·{" "}
        <span className="tm-co">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logos/takumi.png" alt="" width={16} height={16} />
          Takumi
        </span>
      </span>
    </figcaption>
  );
}

export default function Testimonials() {
  return (
    <section className="tm" aria-labelledby="tm-title">
      <div className="wrap">
        <span className="tm-eyebrow">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logos/takumi.png" alt="" width={16} height={16} />
          From engineers at Takumi
        </span>
        <h2 id="tm-title" className="tm-h2">
          Already on the team.
        </h2>

        <figure className="tm-lead">
          <blockquote>
            <p className="tm-lead-q">&ldquo;{PEOPLE.lead.quote}&rdquo;</p>
            <p className="tm-lead-more">{PEOPLE.lead.more}</p>
          </blockquote>
          <Who name={PEOPLE.lead.name} role={PEOPLE.lead.role} />
        </figure>

        <div className="tm-grid">
          {PEOPLE.rest.map((p) => (
            <figure key={p.name} className="tm-card">
              <blockquote>
                <p>&ldquo;{p.quote}&rdquo;</p>
              </blockquote>
              <Who name={p.name} role={p.role} />
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
