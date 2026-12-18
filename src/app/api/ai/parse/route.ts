import { getScenario, scenarioParseOptions, scenarioSource } from "@/lib/demo-data";
import { isKoreanText } from "@/lib/parser-en";
import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { createTaskRecord } from "@/lib/pipeline";
import { publicTask } from "@/lib/public";
import { peekState } from "@/lib/store";

export const dynamic = "force-dynamic";

interface Body {
  text?: string;
  scenario_key?: string;
  lang?: string;
}

/** POST /api/ai/parse — stateless: Korean instruction → structured tasks + ambiguities + gate (not persisted). */
export async function POST(req: Request) {
  try {
    const body = await readJson<Body>(req);
    const scenario = body.scenario_key ? getScenario(body.scenario_key) : undefined;
    const text = (body.text ?? (scenario ? scenarioSource(scenario, body.lang === "ko" ? "ko" : "en") : "")).trim();
    if (!text) return jsonError("bad_request", "text가 필요합니다.", 400);
    if (text.length > 1000) return jsonError("bad_request", "The instruction is too long (max 1,000 characters).", 413);

    const state = await peekState();
    const task = await createTaskRecord({
      sourceText: text,
      unitDict: state?.unit_dict ?? [],
      scenarioKey: scenario?.key ?? null,
      scenarioTitle: scenario ? (isKoreanText(text) ? scenario.title : scenario.en.title) : null,
      parseOptions: scenario ? scenarioParseOptions(scenario, isKoreanText(text) ? "ko" : "en") : undefined,
    });
    return jsonOk({ task: publicTask(task), structured: task.structured, gate: task.gate });
  } catch (err) {
    return handleError(err);
  }
}
