import { handleError, jsonOk } from "@/lib/http";
import { publicState } from "@/lib/public";
import { resetState, taskSummary } from "@/lib/store";

export const dynamic = "force-dynamic";

/** POST /api/demo/reset — explicit re-seed of the Demo Kitchen (3 scenarios + 1 completed card). */
export async function POST() {
  try {
    const state = await resetState();
    return jsonOk({ state: publicState(state), summary: taskSummary(state) });
  } catch (err) {
    return handleError(err);
  }
}
