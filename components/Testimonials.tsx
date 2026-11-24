/* ═══════════════════════════════════════════════════════════════════════
   Home (Individual): what people using Kryex Code said, in their own words,
   lightly tidied for grammar and wording only — no model names, nothing
   added. Names, roles and companies as the founders gave them:
     • Geetha B.R, Founder, Spurzee Technologies (2026-11-24)
     • Prasanna, Sanjay, Jeni at Takumi (handwritten feedback, 14 Nov 2026)
   Flat and typographic: no stars, no photos; each company's logo, small. ═ */

type Co = { name: string; logo: string; square?: boolean };
const SPURZEE: Co = { name: "Spurzee Technologies", logo: "/logos/spurzee.png", square: true };
const TAKUMI: Co = { name: "Takumi", logo: "/logos/takumi.png" };

const LEAD = {
  quote: "Kryex Code is part of our day-to-day engineering.",
  more: "It builds complete software end to end, and we use it to refine our trading systems and develop the machine-learning models that drive our trading automation.",
  name: "Geetha B.R",
  role: "Founder",
  co: SPURZEE,
};

const REST = [
  {
    quote: "Kryex has been my software architect. It took care of the software components and interfaces for our VCU platform, end to end.",
    name: "Prasanna",
    role: "Systems Engineer",
    co: TAKUMI,
  },
  {
    quote: "The model integration worked very well, and so did the sub-agents and orchestration. Every set of rules was helpful.",
    name: "Sanjay",
    role: "Full-stack Developer",
    co: TAKUMI,
  },
  {
    quote: "I used it mostly for coding tasks, and it performed very well. Next, I'm going to use it for research too.",
    name: "Jeni",
    role: "Full-stack Developer",
    co: TAKUMI,
  },
];

function Who({ name, role, co }: { name: string; role: string; co: Co }) {
  return (
    <figcaption className="tm-who">
      <span className="tm-name">{name}</span>
      <span className="tm-role">
        {role} ·{" "}
        <span className="tm-co">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={co.logo} alt="" width={16} height={16} className={co.square ? "tm-logo-sq" : undefined} />
          {co.name}
        </span>
      </span>
    </figcaption>
  );
}

export default function Testimonials() {
  return (
    <section className="tm" aria-labelledby="tm-title">
      <div className="wrap">
        <span className="tm-eyebrow">From teams building with Kryex Code</span>
        <h2 id="tm-title" className="tm-h2">
          In their own words.
        </h2>

        <figure className="tm-lead">
          <blockquote>
            <p className="tm-lead-q">&ldquo;{LEAD.quote}&rdquo;</p>
            <p className="tm-lead-more">{LEAD.more}</p>
          </blockquote>
          <Who name={LEAD.name} role={LEAD.role} co={LEAD.co} />
        </figure>

        <div className="tm-grid">
          {REST.map((p) => (
            <figure key={p.name} className="tm-card">
              <blockquote>
                <p>&ldquo;{p.quote}&rdquo;</p>
              </blockquote>
              <Who name={p.name} role={p.role} co={p.co} />
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
