import { redirect } from "next/navigation";

/* Direct navigation to /docs/en (no page slug) lands on Getting Started
   too — no separate hub/card-grid screen to click through first. */
export default function DocsEnRoot() {
  redirect("/docs/en/getting-started");
}
