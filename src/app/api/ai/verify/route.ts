import { getScenario } from "@/lib/demo-data";
import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { createTaskRecord } from "@/lib/pipeline";
import { peekState } from "@/lib/store";

export const dynamic = "force-dynamic";

interface Body {
  text?: string;
  scenario_key?: string;
}

/** POST /api/ai/verify — stateless: back-translation verification result (numbers, times, allergens). */
export async function POST(req: Request) {
  try {
    const body = await readJson<Body>(req);
    const scenario = body.scenario_key ? getScenario(body.scenario_key) : undefined;
    const text = (body.text ?? scenario?.source ?? "").trim();
    if (!text) return jsonError("bad_request", "text가 필요합니다.", 400);

    const state = await peekState();
    const task = await createTaskRecord({
      sourceText: text,
      unitDict: state?.unit_dict ?? [],
      parseOptions: scenario?.parseOptions,
    });
    return jsonOk({ verification: task.verification, gate: task.gate, status: task.status });
  } catch (err) {
    return handleError(err);
  }
}
