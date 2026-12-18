import { isAmplifyDataEnabled } from "@/lib/amplify-data";
import { publicState } from "@/lib/public";
import { loadState, taskSummary } from "@/lib/store";
import { jsonOk, handleError } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * GET /api/state — public demo state (store, unit dictionary, tasks, summaries).
 * Read-back answer keys are stripped by publicState() — grading is server-side.
 * In Amplify mode this route is READ-ONLY (no store/member/seed writes on GET).
 */
export async function GET() {
  try {
    const state = await loadState();
    const amplify = isAmplifyDataEnabled();
    return jsonOk({
      state: publicState(state),
      summary: taskSummary(state),
      modes: {
        ai: process.env.BEDROCK_REGION && (process.env.BEDROCK_MODEL_ID || process.env.AI_MODEL_ID) ? "bedrock" : "deterministic",
        data: amplify ? "amplify" : "file",
        initialized: !amplify || Boolean(state.store.id),
        bootstrap_needed: amplify && !state.store.id,
        demo_auto: process.env.KITCHENBRIDGE_DEMO_AUTO !== "0",
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
