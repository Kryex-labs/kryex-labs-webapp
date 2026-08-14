import { redirect } from "next/navigation";

/* /docs has no content of its own — it always resolves to a language,
   and lands directly on the first real guide (no intermediate
   card-grid "pick a page" screen — same convention Claude Docs uses,
   where the root lands straight on Getting Started > Overview). English
   is the only language with real content today (see
   components/DocsHeader.tsx for the switcher UI showing the others as
   structurally ready but not yet translated). */
export default function DocsRoot() {
  redirect("/docs/en/getting-started");
}
