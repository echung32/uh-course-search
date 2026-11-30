import type { z } from "zod";

/**
 * A Zod error's first issue as one log-friendly line: `"<dot.path>: <message>"`
 * (array indices are path segments, e.g. `data.3.enrollment: …`), or just the
 * message when the issue is at the root.
 */
export function formatZodIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return error.message;
  const path = issue.path.map(String).join(".");
  return path ? `${path}: ${issue.message}` : issue.message;
}
