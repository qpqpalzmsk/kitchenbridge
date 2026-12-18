import { HALLUCINATION_DEMO_CANDIDATE as DEMO_CANDIDATE, HALLUCINATION_DEMO_SOURCE as DEMO_SOURCE } from "./demo-data";
import { extractNumbers } from "./parser";
import { CandidateInstructionSchema, type CandidateInstruction, type GroundingViolation } from "./schema";

// ---------------------------------------------------------------------------
// Grounding guard — "the AI never invents ingredients, quantities or times"
// Any item / quantity / unit / deadline / location in an LLM draft that is not
// literally present in the Korean source text is a violation → reject (fail-closed).
// ---------------------------------------------------------------------------

const strip = (s: string) => s.replace(/\s+/g, "");

export interface GroundingResult {
  ok: boolean;
  violations: GroundingViolation[];
  candidate: CandidateInstruction | null;
}

export function checkGrounding(source: string, candidate: unknown): GroundingResult {
  const parsed = CandidateInstructionSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false,
      violations: [
        {
          field: "$",
          value: "",
          message: "AI 초안이 스키마 검증을 통과하지 못했습니다 (fail-closed).",
        },
      ],
      candidate: null,
    };
  }
  const c = parsed.data;
  const numbers = new Set(extractNumbers(source));
  const flatSource = strip(source);
  const violations: GroundingViolation[] = [];

  c.tasks.forEach((t, i) => {
    if (t.item && !flatSource.includes(strip(t.item))) {
      violations.push({
        field: `tasks[${i}].item`,
        value: t.item,
        message: `원문에 없는 식재료 ‘${t.item}’`,
      });
    }
    if (t.quantity) {
      if (t.quantity.raw && !flatSource.includes(strip(t.quantity.raw))) {
        violations.push({
          field: `tasks[${i}].quantity.raw`,
          value: t.quantity.raw,
          message: `원문에 없는 수량 ‘${t.quantity.raw}’`,
        });
      }
      if (t.quantity.value != null && !numbers.has(String(t.quantity.value))) {
        violations.push({
          field: `tasks[${i}].quantity.value`,
          value: String(t.quantity.value),
          message: `원문에 없는 수량 값 ‘${t.quantity.value}’`,
        });
      }
      if (t.quantity.unit && !source.includes(t.quantity.unit)) {
        violations.push({
          field: `tasks[${i}].quantity.unit`,
          value: t.quantity.unit,
          message: `원문에 없는 단위 ‘${t.quantity.unit}’`,
        });
      }
    }
    if (t.deadline) {
      if (t.deadline.raw && !flatSource.includes(strip(t.deadline.raw))) {
        violations.push({
          field: `tasks[${i}].deadline.raw`,
          value: t.deadline.raw,
          message: `원문에 없는 시각 ‘${t.deadline.raw}’`,
        });
      }
      if (t.deadline.time) {
        const m = t.deadline.time.match(/^(\d{1,2}):(\d{2})$/);
        if (!m) {
          violations.push({
            field: `tasks[${i}].deadline.time`,
            value: t.deadline.time,
            message: `시각 형식이 올바르지 않습니다 ‘${t.deadline.time}’`,
          });
        } else {
          const h = Number(m[1]);
          const h12 = h > 12 ? h - 12 : h;
          if (!numbers.has(String(h)) && !numbers.has(String(h12))) {
            violations.push({
              field: `tasks[${i}].deadline.time`,
              value: t.deadline.time,
              message: `원문에 없는 시각 ‘${t.deadline.time}’`,
            });
          }
        }
      }
    }
    if (t.location && !flatSource.includes(strip(t.location))) {
      violations.push({
        field: `tasks[${i}].location`,
        value: t.location,
        message: `원문에 없는 장소 ‘${t.location}’`,
      });
    }
    for (const num of t.title_ko.match(/\d+(?:\.\d+)?/g) ?? []) {
      if (!numbers.has(num)) {
        violations.push({
          field: `tasks[${i}].title_ko`,
          value: num,
          message: `제목의 숫자 ‘${num}’이(가) 원문에 없습니다`,
        });
      }
    }
  });

  return { ok: violations.length === 0, violations, candidate: c };
}

/** Demo candidate used on /demo to show the guard blocking an invented ingredient/quantity/time. */
export const HALLUCINATION_DEMO_CANDIDATE = DEMO_CANDIDATE;
export const HALLUCINATION_DEMO_SOURCE = DEMO_SOURCE;
