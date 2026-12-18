import type {
  AppState,
  PublicAppState,
  PublicReadbackQuestion,
  PublicTaskRecord,
  ReadbackQuestion,
  TaskRecord,
} from "./schema";

// ---------------------------------------------------------------------------
// Public view — what the browser is allowed to receive.
//
// Server-side grading (pipeline.gradeReadback) keeps the answer key in memory;
// every API response passes through publicTask()/publicState() so `correct`,
// `explain` and `explain_ko` never leave the server. The re-explanation and
// correct label are only returned in `corrections[]` after a WRONG answer.
// ---------------------------------------------------------------------------

export function publicReadbackQuestion(q: ReadbackQuestion): PublicReadbackQuestion {
  const { correct: _correct, explain: _explain, explain_ko: _explainKo, ...rest } = q;
  return rest;
}

export function publicTask(record: TaskRecord): PublicTaskRecord {
  const readback = record.readback
    ? {
        vi: record.readback.vi.map(publicReadbackQuestion),
        zh: record.readback.zh.map(publicReadbackQuestion),
      }
    : null;
  return { ...record, readback };
}

export function publicState(state: AppState): PublicAppState {
  return { ...state, tasks: state.tasks.map(publicTask) };
}

/** Worker ids come from the client (device-local) in the demo; keep them short and printable. */
export function normalizeWorkerId(raw: unknown, fallback = "demo-worker"): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return fallback;
  return s.replace(/[^\w.\-:@가-힣]/g, "").slice(0, 64) || fallback;
}
