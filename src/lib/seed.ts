import {
  COMPLETED_SAMPLE,
  DEMO_SCENARIOS,
  DEMO_STORE_ID,
  DEMO_STORE_NAME,
  scenarioParseOptions,
  scenarioSource,
  type SourceLang,
} from "./demo-data";
import {
  ackSafety,
  createTaskRecord,
  gradeReadback,
  nowIso,
  sendTask,
  toggleTaskCheck,
} from "./pipeline";
import { STATE_VERSION, type AppState } from "./schema";

export function emptyState(resetCount = 0): AppState {
  return {
    version: STATE_VERSION,
    store: { id: DEMO_STORE_ID, name: DEMO_STORE_NAME, demo: true },
    unit_dict: [],
    tasks: [],
    initialized_at: nowIso(),
    reset_count: resetCount,
  };
}

/**
 * Build the Demo Kitchen state:
 *  - 3 interactive scenarios (S1 needs vague clarification, S2 needs unit/time
 *    clarification + allergy, S3 is fail-closed blocked by a safety conflict)
 *  - 1 pre-completed card (sent → readback passed → all checked → completed)
 * The unit dictionary starts EMPTY on purpose so the demo shows the
 * "1박스 = 몇 kg?" clarification and then remembers the owner's answer.
 */
export async function buildSeedState(resetCount = 0, lang: SourceLang = "en"): Promise<AppState> {
  const state = emptyState(resetCount);

  // Language-aware seed: EN (default) parses the English scenario sources, KO parses the Korean originals.
  for (const sc of DEMO_SCENARIOS) {
    const rec = await createTaskRecord({
      sourceText: scenarioSource(sc, lang),
      unitDict: state.unit_dict,
      scenarioKey: sc.key,
      scenarioTitle: lang === "ko" ? sc.title : sc.en.title,
      seeded: true,
      parseOptions: scenarioParseOptions(sc, lang),
    });
    state.tasks.push(rec);
  }

  // Completed sample: parse → send → worker passes readback → all checks ticked
  let rec = await createTaskRecord({
    sourceText: lang === "ko" ? COMPLETED_SAMPLE.source : COMPLETED_SAMPLE.source_en,
    unitDict: state.unit_dict,
    scenarioKey: COMPLETED_SAMPLE.key,
    scenarioTitle: lang === "ko" ? COMPLETED_SAMPLE.title : COMPLETED_SAMPLE.enTitle,
    seeded: true,
    parseOptions: COMPLETED_SAMPLE.parseOptions,
  });
  if (rec.structured.safety.length) rec = ackSafety(rec);
  if (rec.gate.can_send) {
    rec = sendTask(rec);
    const lang = "vi" as const;
    const workerId = "vi-seed-worker";
    const qs = rec.readback?.[lang] ?? [];
    const answers = qs.map((q) => ({ question_id: q.id, option_id: q.correct }));
    if (answers.length) {
      const graded = gradeReadback(rec, lang, answers, "Lê Thị B (demo)", { workerId });
      rec = graded.record;
    }
    for (const t of rec.structured.tasks) rec = toggleTaskCheck(rec, t.id, true, workerId);
  }
  state.tasks.push(rec);

  return state;
}
