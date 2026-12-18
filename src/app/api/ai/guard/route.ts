import {
  HALLUCINATION_DEMO_CANDIDATE,
  HALLUCINATION_DEMO_SOURCE,
  checkGrounding,
  groundingFields,
} from "@/lib/guard";
import { handleError, jsonOk, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

interface Body {
  source_text?: string;
  candidate?: unknown;
}

/**
 * POST /api/ai/guard — grounding guard demo: an untrusted AI draft is compared against the
 * Korean source text. Any invented ingredient, quantity, unit, time or location → blocked.
 * Returns a field-level diff (`grounded` true/false) for the source-vs-draft visualization.
 * With an empty body it runs the built-in hallucination demo.
 */
export async function POST(req: Request) {
  try {
    const body = await readJson<Body>(req);
    const source = body.source_text ?? HALLUCINATION_DEMO_SOURCE;
    const candidate = body.candidate ?? HALLUCINATION_DEMO_CANDIDATE;
    const guard = checkGrounding(source, candidate);
    const diff = groundingFields(source, candidate, guard.violations);
    return jsonOk({
      source_text: source,
      candidate,
      blocked: !guard.ok,
      verdict: guard.ok ? "PASSED — 원문과 일치" : "BLOCKED — 원문에 없는 내용(fail-closed)",
      violations: guard.violations,
      diff,
      summary: {
        fields: diff.length,
        blocked_fields: diff.filter((d) => !d.grounded).length,
        tasks: Array.isArray((candidate as { tasks?: unknown[] })?.tasks) ? (candidate as { tasks: unknown[] }).tasks.length : 0,
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
