import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { clarifyTask } from "@/lib/pipeline";
import { publicTask } from "@/lib/public";
import { mutateState } from "@/lib/store";

export const dynamic = "force-dynamic";

interface Body {
  ambiguity_id?: string;
  answer?: string;
}

/** POST /api/tasks/:id/clarify — answer a unit/time/vague/quantity question; updates the store unit dictionary. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const body = await readJson<Body>(req);
    if (!body.ambiguity_id) return jsonError("bad_request", "ambiguity_id가 필요합니다.", 400);

    const result = await mutateState(async (state) => {
      const idx = state.tasks.findIndex((t) => t.id === id);
      if (idx < 0) throw Object.assign(new Error("작업을 찾을 수 없습니다."), { code: "not_found" });
      const out = await clarifyTask(state.tasks[idx], state.unit_dict, body.ambiguity_id!, body.answer ?? "");
      state.tasks[idx] = out.record;
      state.unit_dict = out.unitDict;
      return { state, result: out };
    });

    return jsonOk({ task: publicTask(result.record), unit_dict: result.unitDict });
  } catch (err) {
    return handleError(err);
  }
}
