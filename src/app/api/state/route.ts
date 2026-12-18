import { loadState, taskSummary } from "@/lib/store";
import { jsonOk, handleError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** GET /api/state — full demo state (store, unit dictionary, tasks, summaries). */
export async function GET() {
  try {
    const state = await loadState();
    return jsonOk({
      state,
      summary: taskSummary(state),
      modes: {
        ai: process.env.BEDROCK_REGION && (process.env.BEDROCK_MODEL_ID || process.env.AI_MODEL_ID) ? "bedrock" : "deterministic",
        data: process.env.DATA_BACKEND === "amplify" ? "amplify" : "file",
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
