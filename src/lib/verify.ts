import { translateItem } from "./lexicon";
import { isKoreanText } from "./parser-en";
import type { StructuredInstruction, Translation, VerifyCheck, VerifyResult } from "./schema";

// ---------------------------------------------------------------------------
// Back-translation verification (fail-closed)
// Numbers, converted quantities, times and allergens in the worker-language
// output are compared against the structured source facts by code.
// Any mismatch blocks sending (gate: verification_failed).
// ---------------------------------------------------------------------------

export function verifyTranslation(
  structured: StructuredInstruction,
  translation: Translation,
): VerifyResult {
  const checks: VerifyCheck[] = [];
  const issues: string[] = [];
  const en = !isKoreanText(structured.source_text);

  // Token-boundary match: expecting "2" must NOT be satisfied by "12" or "20".
  const hasNumberToken = (text: string, num: string): boolean => {
    const esc = num.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![\\d.])${esc}(?![\\d.])`).test(text);
  };

  if (translation.steps.length !== structured.tasks.length) {
    issues.push(en ? `step count mismatch (${structured.tasks.length} → ${translation.steps.length})` : `단계 수 불일치 (${structured.tasks.length} → ${translation.steps.length})`);
  }

  for (const task of structured.tasks) {
    const step = translation.steps.find((s) => s.task_id === task.id);
    if (!step) {
      issues.push(en ? `missing task: ${task.title_ko}` : `작업 누락: ${task.title_ko}`);
      continue;
    }

    if (task.quantity && task.quantity.value !== null) {
      const expected = String(task.quantity.value);
      const found = step.quantity_text ?? "";
      const ok = hasNumberToken(found, expected);
      checks.push({
        item: `quantity:${task.id}`,
        expected: `${expected}${task.quantity.unit ?? ""}`,
        found,
        ok,
      });
      if (!ok) issues.push(en ? `quantity mismatch: ${task.title_ko}` : `수량 불일치: ${task.title_ko}`);

      if (task.quantity.normalized && task.quantity.normalized.note) {
        const normExpected = String(task.quantity.normalized.value);
        const ok2 = hasNumberToken(found, normExpected);
        checks.push({
          item: `quantity_normalized:${task.id}`,
          expected: `${normExpected}${task.quantity.normalized.unit}`,
          found,
          ok: ok2,
        });
        if (!ok2) issues.push(en ? `unit conversion mismatch: ${task.title_ko}` : `단위 변환 불일치: ${task.title_ko}`);
      }
    }

    if (task.deadline?.time) {
      const found = step.deadline_text ?? "";
      const ok = hasNumberToken(found, task.deadline.time);
      checks.push({ item: `deadline:${task.id}`, expected: task.deadline.time, found, ok });
      if (!ok) issues.push(en ? `time mismatch: ${task.title_ko}` : `시간 불일치: ${task.title_ko}`);
    }

    if (task.location) {
      const num = task.location.match(/\d+/)?.[0];
      if (num) {
        const found = step.location_text ?? "";
        const ok = hasNumberToken(found, num);
        checks.push({ item: `location:${task.id}`, expected: num, found, ok });
        if (!ok) issues.push(en ? `location mismatch: ${task.title_ko}` : `장소 불일치: ${task.title_ko}`);
      }
    }

    if (task.item) {
      const itemTr = translateItem(task.item, translation.lang) ?? task.item;
      const ok = step.title.includes(itemTr) || step.source_ko.includes(task.item);
      checks.push({ item: `item:${task.id}`, expected: itemTr, found: step.title, ok });
      if (!ok) issues.push(en ? `item mismatch: ${task.title_ko}` : `품목 불일치: ${task.title_ko}`);
    }
  }

  for (const safety of structured.safety) {
    const tr = translation.safety.find((s) => s.id === safety.id);
    if (!tr) {
      issues.push(en ? `missing safety item: ${safety.text_ko}` : `안전 항목 누락: ${safety.text_ko}`);
      continue;
    }
    if (safety.kind === "allergy" && safety.allergen) {
      const expected = translateItem(safety.allergen, translation.lang) ?? safety.allergen;
      // Allergen must be named AND the sentence must carry a prohibition
      // (so "Dùng đậu phộng thoải mái" / "可以随便用" can never pass).
      const prohibition = translation.lang === "vi" ? /KHÔNG/i.test(tr.text) : /禁止/.test(tr.text);
      const ok = (tr.text.includes(expected) || tr.badge.includes(expected)) && prohibition;
      checks.push({ item: `allergen:${safety.id}`, expected, found: tr.text, ok });
      if (!ok) issues.push(en ? `allergen translation mismatch: ${safety.allergen}` : `알레르기 번역 불일치: ${safety.allergen}`);
    } else {
      const ok = tr.text.length > 0 && tr.badge.length > 0;
      checks.push({ item: `safety:${safety.id}`, expected: safety.kind, found: tr.badge, ok });
      if (!ok) issues.push(en ? `safety item translation mismatch: ${safety.text_ko}` : `안전 항목 번역 불일치: ${safety.text_ko}`);
    }
  }

  return {
    lang: translation.lang,
    ok: issues.length === 0,
    checked: checks,
    issues,
  };
}
