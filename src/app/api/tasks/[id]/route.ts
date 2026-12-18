import { handleError, jsonError, jsonOk } from "@/lib/http";
import { publicTask } from "@/lib/public";
import { loadState } from "@/lib/store";

export const dynamic = "force-dynamic";

/** GET /api/tasks/:id */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const state = await loadState();
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return jsonError("not_found", "작업을 찾을 수 없습니다.", 404);
    return jsonOk({ task: publicTask(task) });
  } catch (err) {
    return handleError(err);
  }
}
