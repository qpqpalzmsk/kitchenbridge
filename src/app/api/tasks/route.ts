import { getScenario, scenarioParseOptions, scenarioSource, type SourceLang } from "@/lib/demo-data";
import { isKoreanText } from "@/lib/parser-en";
import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { createTaskRecord } from "@/lib/pipeline";
import { publicTask } from "@/lib/public";
import { mutateState } from "@/lib/store";

export const dynamic = "force-dynamic";

interface CreateBody {
  source_text?: string;
  scenario_key?: string | null;
  scenario_title?: string | null;
  /** which language to use when only a scenario_key is sent (default: en). */
  lang?: string;
}

/** POST /api/tasks — parse a Korean instruction into a structured task card (blocked until clarified). */
export async function POST(req: Request) {
  try {
    const body = await readJson<CreateBody>(req);
    const scenario = body.scenario_key ? getScenario(body.scenario_key) : undefined;
    const wantLang: SourceLang = body.lang === "ko" ? "ko" : "en";
    const sourceText = (body.source_text ?? (scenario ? scenarioSource(scenario, wantLang) : "")).trim();
    if (!sourceText) return jsonError("bad_request", "지시 내용을 입력해 주세요.", 400);
    if (sourceText.length > 1000) return jsonError("bad_request", "The instruction is too long (max 1,000 characters).", 413);

    const record = await mutateState(async (state) => {
      const rec = await createTaskRecord({
        sourceText,
        unitDict: state.unit_dict,
        scenarioKey: scenario?.key ?? body.scenario_key ?? null,
        scenarioTitle: scenario
          ? isKoreanText(sourceText)
            ? scenario.title
            : scenario.en.title
          : body.scenario_title ?? null,
        parseOptions: scenario ? scenarioParseOptions(scenario, isKoreanText(sourceText) ? "ko" : "en") : undefined,
      });
      state.tasks.push(rec);
      return { state, result: rec };
    });

    return jsonOk({ task: publicTask(record) });
  } catch (err) {
    return handleError(err);
  }
}
