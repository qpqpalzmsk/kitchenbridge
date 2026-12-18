import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { mutateState } from "@/lib/store";
import { loadState } from "@/lib/store";
import type { UnitDictEntry } from "@/lib/schema";

export const dynamic = "force-dynamic";

interface Body {
  term?: string;
  applies_to?: string;
  per_unit?: number;
  base_unit?: string;
}

/** GET /api/units — the store unit dictionary (e.g. 양파 1박스 = 10kg). */
export async function GET() {
  try {
    const state = await loadState();
    return jsonOk({ unit_dict: state.unit_dict });
  } catch (err) {
    return handleError(err);
  }
}

/** POST /api/units — add/update one unit dictionary entry. */
export async function POST(req: Request) {
  try {
    const body = await readJson<Body>(req);
    const term = body.term?.trim();
    const per = Number(body.per_unit);
    const base = body.base_unit?.trim();
    if (!term || !base || !(per > 0)) {
      return jsonError("bad_request", "term, base_unit, per_unit(>0)이 필요합니다.", 400);
    }
    const applies = body.applies_to?.trim() || "*";
    const entry: UnitDictEntry = {
      id: `unit-${term}-${applies}`,
      term,
      applies_to: applies,
      per_unit: per,
      base_unit: base,
      label: `1${term} = ${per}${base}${applies !== "*" ? ` (${applies})` : ""}`,
      updated_at: new Date().toISOString(),
    };
    const unit_dict = await mutateState(async (state) => {
      state.unit_dict = [...state.unit_dict.filter((e) => !(e.term === term && e.applies_to === applies)), entry];
      return { state, result: state.unit_dict };
    });
    return jsonOk({ unit_dict });
  } catch (err) {
    return handleError(err);
  }
}
