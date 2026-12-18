import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { publicState } from "@/lib/public";
import { resetState, taskSummary } from "@/lib/store";

export const dynamic = "force-dynamic";

interface Body {
  /** Source language of the seeded instructions: "en" (default) or "ko". */
  lang?: string;
}

/** Simple in-process throttle: the public demo reset is shared, so reject bursts. */
let lastResetAt = 0;

/** POST /api/demo/reset — explicit re-seed of the Demo Kitchen (3 scenarios + 1 completed card). */
export async function POST(req: Request) {
  try {
    const body = await readJson<Body>(req);
    const raw = (body.lang ?? "en").toString().trim().toLowerCase();
    if (raw !== "en" && raw !== "ko") {
      return jsonError("bad_request", "lang must be 'en' or 'ko'.", 400);
    }
    const now = Date.now();
    if (now - lastResetAt < 800) {
      return jsonError("too_many_requests", "Please wait a moment before resetting again.", 429);
    }
    lastResetAt = now;
    const state = await resetState(raw);
    return jsonOk({ state: publicState(state), summary: taskSummary(state) });
  } catch (err) {
    return handleError(err);
  }
}
