import { DEMO_WORKERS } from "@/lib/lexicon";
import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { canAutoGrade, gradeReadback } from "@/lib/pipeline";
import { publicTask } from "@/lib/public";
import { mutateState } from "@/lib/store";
import type { WorkerLang } from "@/lib/schema";

export const dynamic = "force-dynamic";

interface Body {
  lang?: WorkerLang;
  answers?: { question_id: string; option_id: string }[];
  worker_id?: string;
  member_name?: string;
  /**
   * Scripted /demo helper ONLY: "correct" (submit the right answers) or "wrong_first"
   * (one wrong option on Q1, right answers on the rest). Honored ONLY for server-seeded
   * demo tasks in a demo store when KITCHENBRIDGE_DEMO_AUTO !== "0". The answers are
   * chosen and graded on the server — the browser never receives the answer key.
   */
  mode?: "correct" | "wrong_first";
}

/** POST /api/tasks/:id/readback — server-side grading (wrong → re-explain, no pass). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const body = await readJson<Body>(req);
    const lang = body.lang === "zh" ? "zh" : body.lang === "vi" ? "vi" : null;
    if (!lang) return jsonError("bad_request", "lang은 vi 또는 zh만 가능합니다.", 400);
    const mode = body.mode === "correct" || body.mode === "wrong_first" ? body.mode : null;
    const memberName = body.member_name || DEMO_WORKERS[lang];

    const out = await mutateState(async (state) => {
      const idx = state.tasks.findIndex((t) => t.id === id);
      if (idx < 0) throw Object.assign(new Error("작업을 찾을 수 없습니다."), { code: "not_found" });
      const record = state.tasks[idx];

      let answers = Array.isArray(body.answers) ? body.answers : [];
      if (mode) {
        const allowed = canAutoGrade(record, state.store.demo === true);
        if (!allowed) {
          throw Object.assign(new Error("자동 응답 모드는 시드된 데모 시나리오에서만 사용할 수 있습니다."), {
            code: "demo_auto_forbidden",
          });
        }
        const qs = record.readback?.[lang] ?? [];
        if (!qs.length) throw Object.assign(new Error("되읽기 질문이 아직 준비되지 않았습니다."), { code: "not_ready" });
        answers = qs.map((q, i) => {
          if (i === 0 && mode === "wrong_first") {
            const wrong = q.options.find((o) => o.id !== q.correct);
            return { question_id: q.id, option_id: wrong ? wrong.id : q.correct };
          }
          return { question_id: q.id, option_id: q.correct };
        });
      }

      const graded = gradeReadback(record, lang, answers, memberName, {
        workerId: body.worker_id || (mode ? `demo-${lang}` : undefined),
        auto: Boolean(mode),
      });
      state.tasks[idx] = graded.record;
      return { state, result: { task: graded.record, result: graded.result } };
    });

    return jsonOk({ task: publicTask(out.task), result: out.result });
  } catch (err) {
    return handleError(err);
  }
}
