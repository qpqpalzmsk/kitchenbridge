import { DEMO_WORKERS } from "@/lib/lexicon";
import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { answerQuestion, askQuestion } from "@/lib/pipeline";
import { publicTask } from "@/lib/public";
import { mutateState } from "@/lib/store";
import type { WorkerLang } from "@/lib/schema";

export const dynamic = "force-dynamic";

interface Body {
  lang?: WorkerLang;
  text_orig?: string;
  member_name?: string;
  worker_id?: string;
  question_id?: string;
  answer_ko?: string;
}

/** POST /api/tasks/:id/questions — worker asks in vi/zh → stored with a Korean translation. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const body = await readJson<Body>(req);
    const lang = body.lang === "zh" ? "zh" : body.lang === "vi" ? "vi" : null;
    if (!lang) return jsonError("bad_request", "lang은 vi 또는 zh만 가능합니다.", 400);
    if (!body.text_orig?.trim()) return jsonError("bad_request", "질문 내용을 입력해 주세요.", 400);
    const memberName = body.member_name || DEMO_WORKERS[lang];

    const task = await mutateState(async (state) => {
      const idx = state.tasks.findIndex((t) => t.id === id);
      if (idx < 0) throw Object.assign(new Error("작업을 찾을 수 없습니다."), { code: "not_found" });
      state.tasks[idx] = await askQuestion(state.tasks[idx], lang, body.text_orig!, memberName, body.worker_id);
      return { state, result: state.tasks[idx] };
    });
    return jsonOk({ task: publicTask(task) });
  } catch (err) {
    return handleError(err);
  }
}

interface AnswerBody {
  question_id?: string;
  answer_ko?: string;
}

/** PATCH /api/tasks/:id/questions — manager answers in Korean → translated back to the worker's language. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const body = await readJson<AnswerBody>(req);
    if (!body.question_id) return jsonError("bad_request", "question_id가 필요합니다.", 400);
    if (!body.answer_ko?.trim()) return jsonError("bad_request", "답변을 입력해 주세요.", 400);

    const task = await mutateState(async (state) => {
      const idx = state.tasks.findIndex((t) => t.id === id);
      if (idx < 0) throw Object.assign(new Error("작업을 찾을 수 없습니다."), { code: "not_found" });
      state.tasks[idx] = await answerQuestion(state.tasks[idx], body.question_id!, body.answer_ko!);
      return { state, result: state.tasks[idx] };
    });
    return jsonOk({ task: publicTask(task) });
  } catch (err) {
    return handleError(err);
  }
}
