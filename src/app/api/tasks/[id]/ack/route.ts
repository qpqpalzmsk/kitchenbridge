import { handleError, jsonOk } from "@/lib/http";
import { ackSafety } from "@/lib/pipeline";
import { publicTask } from "@/lib/public";
import { mutateState } from "@/lib/store";

export const dynamic = "force-dynamic";

/** POST /api/tasks/:id/ack — manager confirms the safety/allergy items were reviewed. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const task = await mutateState(async (state) => {
      const idx = state.tasks.findIndex((t) => t.id === id);
      if (idx < 0) throw Object.assign(new Error("작업을 찾을 수 없습니다."), { code: "not_found" });
      state.tasks[idx] = ackSafety(state.tasks[idx]);
      return { state, result: state.tasks[idx] };
    });
    return jsonOk({ task: publicTask(task) });
  } catch (err) {
    return handleError(err);
  }
}
