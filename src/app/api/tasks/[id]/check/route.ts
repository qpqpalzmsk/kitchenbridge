import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { toggleTaskCheck } from "@/lib/pipeline";
import { mutateState } from "@/lib/store";

export const dynamic = "force-dynamic";

interface Body {
  task_item_id?: string;
  done?: boolean;
}

/** POST /api/tasks/:id/check — tick / untick one checklist item on the worker screen. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const body = await readJson<Body>(req);
    if (!body.task_item_id) return jsonError("bad_request", "task_item_id가 필요합니다.", 400);

    const task = await mutateState(async (state) => {
      const idx = state.tasks.findIndex((t) => t.id === id);
      if (idx < 0) throw Object.assign(new Error("작업을 찾을 수 없습니다."), { code: "not_found" });
      state.tasks[idx] = toggleTaskCheck(state.tasks[idx], body.task_item_id!, Boolean(body.done));
      return { state, result: state.tasks[idx] };
    });
    return jsonOk({ task });
  } catch (err) {
    return handleError(err);
  }
}
