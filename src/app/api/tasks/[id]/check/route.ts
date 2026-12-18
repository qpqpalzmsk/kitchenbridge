import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { toggleTaskCheck } from "@/lib/pipeline";
import { publicTask } from "@/lib/public";
import { mutateState } from "@/lib/store";

export const dynamic = "force-dynamic";

interface Body {
  task_item_id?: string;
  done?: boolean;
  worker_id?: string;
}

/**
 * POST /api/tasks/:id/check — tick / untick one checklist item on the worker screen.
 * One tick per item, recording who & when. The worker's own read-back must have passed
 * (otherwise 409 readback_required) and only the checker can untick it.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const body = await readJson<Body>(req);
    if (!body.task_item_id) return jsonError("bad_request", "task_item_id가 필요합니다.", 400);

    const task = await mutateState(async (state) => {
      const idx = state.tasks.findIndex((t) => t.id === id);
      if (idx < 0) throw Object.assign(new Error("작업을 찾을 수 없습니다."), { code: "not_found" });
      state.tasks[idx] = toggleTaskCheck(state.tasks[idx], body.task_item_id!, Boolean(body.done), body.worker_id);
      return { state, result: state.tasks[idx] };
    });
    return jsonOk({ task: publicTask(task) });
  } catch (err) {
    return handleError(err);
  }
}
