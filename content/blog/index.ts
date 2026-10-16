import type { ComponentType } from "react";
import McpToolChanges from "./mcp-tool-changes-after-approval";
import LiveChecks from "./live-checks-not-cached-tokens";
import SevenQuestions from "./questions-security-teams-ask-ai-coding-agents";

/* slug → post body. Metadata (title, author, date, toc, draft) is in lib/blog.ts. */
export const POST_BODIES: Record<string, ComponentType> = {
  "mcp-tool-changes-after-approval": McpToolChanges,
  "live-checks-not-cached-tokens": LiveChecks,
  "questions-security-teams-ask-ai-coding-agents": SevenQuestions,
};
