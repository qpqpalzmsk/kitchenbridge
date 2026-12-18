import { getScenario } from "@/lib/demo-data";
import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { createTaskRecord } from "@/lib/pipeline";
import { publicTask } from "@/lib/public";
import { mutateState } from "@/lib/store";

export const dynamic = "force-dynamic";

interface CreateBody {
  source_text?: string;
  scenario_key?: string | null;
  scenario_title?: string | null;
}

/** POST /api/tasks — parse a Korean instruction into a structured task card (blocked until clarified). */
export async function POST(req: Request) {
  try {
    const body = await readJson<CreateBody>(req);
    const scenario = body.scenario_key ? getScenario(body.scenario_key) : undefined;
    const sourceText = (body.source_text ?? scenario?.source ?? "").trim();
    if (!sourceText) return jsonError("bad_request", "지시 내용을 입력해 주세요.", 400);

    const record = await mutateState(async (state) => {
      const rec = await createTaskRecord({
        sourceText,
        unitDict: state.unit_dict,
        scenarioKey: scenario?.key ?? body.scenario_key ?? null,
        scenarioTitle: scenario?.title ?? body.scenario_title ?? null,
        parseOptions: scenario?.parseOptions,
      });
      state.tasks.push(rec);
      return { state, result: rec };
    });

    return jsonOk({ task: publicTask(record) });
  } catch (err) {
    return handleError(err);
  }
}
