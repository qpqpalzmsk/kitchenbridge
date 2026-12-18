import { DEMO_WORKERS } from "@/lib/lexicon";
import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { gradeReadback } from "@/lib/pipeline";
import { mutateState } from "@/lib/store";
import type { WorkerLang } from "@/lib/schema";

export const dynamic = "force-dynamic";

interface Body {
  lang?: WorkerLang;
  answers?: { question_id: string; option_id: string }[];
  member_name?: string;
}

/** POST /api/tasks/:id/readback — grade the worker's teach-back answers (wrong → re-explain, no pass). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const body = await readJson<Body>(req);
    const lang = body.lang === "zh" ? "zh" : body.lang === "vi" ? "vi" : null;
    if (!lang) return jsonError("bad_request", "lang은 vi 또는 zh만 가능합니다.", 400);
    const answers = Array.isArray(body.answers) ? body.answers : [];
    const memberName = body.member_name || DEMO_WORKERS[lang];

    const out = await mutateState(async (state) => {
      const idx = state.tasks.findIndex((t) => t.id === id);
      if (idx < 0) throw Object.assign(new Error("작업을 찾을 수 없습니다."), { code: "not_found" });
      const graded = gradeReadback(state.tasks[idx], lang, answers, memberName);
      state.tasks[idx] = graded.record;
      return { state, result: { task: graded.record, result: graded.result } };
    });

    return jsonOk({ task: out.task, result: out.result });
  } catch (err) {
    return handleError(err);
  }
}
