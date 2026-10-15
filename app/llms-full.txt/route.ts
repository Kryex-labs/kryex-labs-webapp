import { FAQ_GROUPS } from "@/lib/faq";
import { SITE_URL } from "@/lib/seo";

/* /llms-full.txt — every FAQ answer in one plain-text file, so an AI
   assistant can answer questions about Kryex from a single fetch. Same
   source as the /faq page (lib/faq.ts). */
export const dynamic = "force-static";

export function GET() {
  const sections = FAQ_GROUPS.map(
    (g) =>
      `## ${g.title}\n\n` +
      g.items
        .map((f) => `### ${f.q}\n\n${f.a}${f.link ? `\n\nMore: ${SITE_URL}${f.link.href}` : ""}`)
        .join("\n\n"),
  ).join("\n\n");

  const body = `# Kryex — questions and answers

> Kryex is a governed, self-hosted AI coding agent for enterprises, built by Kryex Labs (${SITE_URL}).

${sections}
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
