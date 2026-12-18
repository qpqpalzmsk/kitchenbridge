/**
 * KitchenBridge smoke test — run with `npm test` (tsx scripts/smoke-test.ts)
 * Exercises the deterministic core: parse → clarify → fail-closed gate →
 * readback (wrong → re-explain → pass) → checks → questions → guard.
 */
import assert from "node:assert/strict";
import { COMPLETED_SAMPLE, DEMO_SCENARIOS, HALLUCINATION_DEMO, getScenario } from "../src/lib/demo-data";
import { checkGrounding } from "../src/lib/guard";
import { parseInstruction } from "../src/lib/parser";
import {
  PipelineError,
  ackSafety,
  answerQuestion,
  askQuestion,
  clarifyTask,
  createTaskRecord,
  gradeReadback,
  sendTask,
  toggleTaskCheck,
} from "../src/lib/pipeline";
import { buildSeedState } from "../src/lib/seed";
import type { TaskRecord } from "../src/lib/schema";

const results: { name: string; ok: boolean; detail?: string }[] = [];
function test(name: string, fn: () => void | Promise<void>) {
  return (async () => {
    try {
      await fn();
      results.push({ name, ok: true });
      console.log(`  ✓ ${name}`);
    } catch (err) {
      results.push({ name, ok: false, detail: err instanceof Error ? err.message : String(err) });
      console.error(`  ✗ ${name}\n    ${err instanceof Error ? err.message : String(err)}`);
    }
  })();
}

const scenarios = DEMO_SCENARIOS;
const s1 = getScenario("galbi-thaw")!;
const s2 = getScenario("onion-kimchi")!;
const s3 = getScenario("allergy-conflict")!;

async function clarifyAll(rec: TaskRecord, presets: { match: string; answer: string }[]) {
  let record = rec;
  let dict = [] as Parameters<typeof clarifyTask>[1];
  for (const p of presets) {
    const amb = record.structured.ambiguities.find(
      (a) => !a.resolved && (a.term.includes(p.match) || p.match.includes(a.term) || a.question_ko.includes(p.match)),
    );
    if (!amb) continue;
    const out = await clarifyTask(record, dict, amb.id, p.answer);
    record = out.record;
    dict = out.unitDict;
  }
  return { record, dict };
}

async function main() {
  console.log("KitchenBridge smoke test\n");

  await test("Scenario B (onion/kimchi/peanut) parses into 2 tasks + 3 ambiguities + allergy", async () => {
    const rec = await createTaskRecord({ sourceText: s2.source, unitDict: [], parseOptions: s2.parseOptions });
    assert.equal(rec.structured.tasks.length, 2, "2 tasks");
    const t1 = rec.structured.tasks[0];
    assert.equal(t1.item, "양파");
    assert.equal(t1.quantity?.value, 2);
    assert.equal(t1.quantity?.unit, "박스");
    assert.equal(t1.location, "냉장고 2층");
    assert.equal(t1.action_code, "slice");
    const t2 = rec.structured.tasks[1];
    assert.equal(t2.item, "김치찌개");
    assert.equal(t2.quantity?.value, 1);
    assert.equal(t2.quantity?.unit, "솥");
    assert.equal(t2.deadline?.raw, "6시 전");
    assert.equal(t2.deadline?.needs_am_pm, true);
    assert.equal(t2.deadline?.time, null);
    const kinds = rec.structured.ambiguities.map((a) => a.kind).sort();
    assert.deepEqual(kinds, ["time", "unit", "unit"]);
    assert.equal(rec.structured.safety.length, 1);
    assert.equal(rec.structured.safety[0].kind, "allergy");
    assert.equal(rec.structured.safety[0].allergen, "땅콩");
    assert.equal(rec.structured.safety_conflicts.length, 0);
    assert.equal(rec.gate.can_send, false);
    assert.equal(rec.status, "needs_clarification");
    assert.equal(rec.translations, null, "no translation while blocked");
  });

  await test("Scenario B: clarification → unit dictionary → normalized 20kg/30 portions → verified translations", async () => {
    let rec = await createTaskRecord({ sourceText: s2.source, unitDict: [], parseOptions: s2.parseOptions });
    const out = await clarifyAll(rec, s2.presets);
    rec = out.record;
    assert.equal(out.dict.length, 2, "2 unit entries (박스, 솥)");
    const t1 = rec.structured.tasks[0];
    assert.deepEqual(t1.quantity?.normalized, { value: 20, unit: "kg", note: "1박스 = 10kg" });
    const t2 = rec.structured.tasks[1];
    assert.deepEqual(t2.quantity?.normalized, { value: 30, unit: "인분", note: "1솥 = 30인분" });
    assert.equal(t2.deadline?.time, "18:00");
    assert.equal(t2.deadline?.needs_am_pm, false);
    assert.equal(rec.structured.ambiguities.every((a) => a.resolved), true);
    assert.ok(rec.translations && rec.verification && rec.readback);
    assert.equal(rec.verification.vi.ok, true, rec.verification.vi.issues.join("; "));
    assert.equal(rec.verification.zh.ok, true, rec.verification.zh.issues.join("; "));
    assert.ok(rec.translations!.vi.steps[0].quantity_text?.includes("2 thùng (20 kg)"), rec.translations!.vi.steps[0].quantity_text ?? "");
    assert.ok(rec.translations!.zh.steps[0].quantity_text?.includes("2箱 (20公斤)"), rec.translations!.zh.steps[0].quantity_text ?? "");
    assert.ok(rec.translations!.vi.safety[0].text.includes("đậu phộng"));
    assert.ok(rec.translations!.zh.safety[0].text.includes("花生"));
    assert.equal(rec.readback!.vi.length, 3, "3 readback questions (safety + quantity + deadline)");
    assert.equal(rec.readback!.vi[0].fact, "safety");
    assert.equal(rec.readback!.zh[0].is_safety, true);
    // Safety acknowledgment still required → gate blocks
    assert.equal(rec.gate.can_send, false);
    assert.ok(rec.gate.reasons.some((r) => r.code === "safety_ack"));
    assert.equal(rec.status, "needs_clarification");
    rec = ackSafety(rec);
    assert.equal(rec.gate.can_send, true, rec.gate.reasons.map((r) => r.text).join(" "));
    assert.equal(rec.status, "ready");
    rec = sendTask(rec);
    assert.equal(rec.status, "sent");
    assert.ok(rec.sent_at);
  });

  await test("Scenario B: wrong read-back is detected → simplified re-explanation → retry passes → 이해 확인됨", async () => {
    let rec = await createTaskRecord({ sourceText: s2.source, unitDict: [], parseOptions: s2.parseOptions });
    rec = (await clarifyAll(rec, s2.presets)).record;
    rec = ackSafety(rec);
    rec = sendTask(rec);
    const qs = rec.readback!.vi;
    const wrongOption = qs[0].options.find((o) => o.id !== qs[0].correct)!.id;
    const first = gradeReadback(
      rec,
      "vi",
      qs.map((q, i) => ({ question_id: q.id, option_id: i === 0 ? wrongOption : q.correct })),
      "Nguyễn Văn A (가상)",
    );
    assert.equal(first.result.passed, false);
    assert.equal(first.result.wrong_count, 1);
    assert.equal(first.result.corrections.length, 1);
    assert.equal(first.result.corrections[0].question_id, qs[0].id);
    assert.ok(first.result.corrections[0].explain.includes("đậu phộng"), first.result.corrections[0].explain);
    assert.equal(first.record.status, "sent");
    assert.equal(first.record.confirmations.length, 1);
    assert.equal(first.record.confirmations[0].passed, false);
    // retry with all correct
    const second = gradeReadback(
      first.record,
      "vi",
      qs.map((q) => ({ question_id: q.id, option_id: q.correct })),
      "Nguyễn Văn A (가상)",
    );
    assert.equal(second.result.passed, true);
    assert.equal(second.result.attempt, 2);
    assert.equal(second.record.status, "understood");
    assert.ok(second.record.understood_at);
    // complete all checklist items → completed
    let r = second.record;
    for (const t of r.structured.tasks) r = toggleTaskCheck(r, t.id, true);
    assert.equal(r.status, "completed");
    assert.ok(r.completed_at);
    // uncheck → back to understood
    r = toggleTaskCheck(r, r.structured.tasks[0].id, false);
    assert.equal(r.status, "understood");
  });

  await test("Scenario B: worker question (vi) → Korean for manager → answer back in vi", async () => {
    let rec = await createTaskRecord({ sourceText: s2.source, unitDict: [], parseOptions: s2.parseOptions });
    rec = (await clarifyAll(rec, s2.presets)).record;
    rec = ackSafety(rec);
    rec = sendTask(rec);
    rec = await askQuestion(rec, "vi", "Hành tây cắt dày bao nhiêu?", "Nguyễn Văn A (가상)");
    assert.equal(rec.questions.length, 1);
    assert.equal(rec.questions[0].text_ko, "양파를 얼마나 굵게 썰어요?");
    rec = await answerQuestion(rec, rec.questions[0].id, "양파는 5mm 정도로 썰어 주세요");
    assert.equal(rec.questions[0].status, "answered");
    assert.equal(rec.questions[0].answer_translated, "Cắt hành tây dày khoảng 5 mm nhé.");
    rec = await askQuestion(rec, "zh", "洋葱要切多厚？", "王伟 (가상)");
    assert.equal(rec.questions[1].text_ko, "양파를 얼마나 굵게 썰어요?");
  });

  await test("Scenario A (galbi): '적당히' → vague clarification, fire + hygiene safety, 5kg grounded", async () => {
    let rec = await createTaskRecord({ sourceText: s1.source, unitDict: [], parseOptions: s1.parseOptions });
    assert.equal(rec.structured.tasks.length, 3, JSON.stringify(rec.structured.tasks.map((t) => t.title_ko)));
    const titles = rec.structured.tasks.map((t) => t.title_ko);
    assert.ok(titles[0].includes("뼈구이") && titles[0].includes("해동"), titles[0]);
    assert.equal(rec.structured.tasks[0].quantity?.value, 5);
    assert.equal(rec.structured.tasks[0].quantity?.unit, "kg");
    assert.equal(rec.structured.tasks[1].duration_ko, "30분");
    assert.ok(rec.structured.tasks[1].title_ko.includes("양념"), rec.structured.tasks[1].title_ko);
    const vague = rec.structured.ambiguities.find((a) => a.kind === "vague");
    assert.ok(vague, "vague ambiguity");
    assert.equal(vague!.term, "적당히");
    assert.equal(rec.structured.ambiguities.length, 1, JSON.stringify(rec.structured.ambiguities.map((a) => a.term)));
    const kinds = rec.structured.safety.map((x) => x.kind).sort();
    assert.deepEqual(kinds, ["fire", "hygiene"]);
    assert.equal(rec.gate.can_send, false);
    const out = await clarifyTask(rec, [], vague!.id, "뼈구이 1kg당 양념 100g");
    rec = out.record;
    assert.equal(rec.structured.ambiguities.every((a) => a.resolved), true);
    assert.ok(rec.structured.tasks.some((t) => (t.note_ko ?? "").includes("뼈구이 1kg당 양념 100g")));
    assert.ok(rec.translations && rec.verification!.vi.ok && rec.verification!.zh.ok, JSON.stringify(rec.verification?.vi.issues));
    rec = ackSafety(rec);
    assert.equal(rec.gate.can_send, true, rec.gate.reasons.map((r) => r.text).join(" "));
  });

  await test("Scenario C (shrimp allergy + shrimp fried rice): safety conflict → fail-closed, send throws", async () => {
    const rec = await createTaskRecord({ sourceText: s3.source, unitDict: [], parseOptions: s3.parseOptions });
    assert.equal(rec.structured.safety_conflicts.length, 1);
    assert.equal(rec.structured.safety_conflicts[0].allergen, "새우");
    assert.ok(rec.structured.safety_conflicts[0].task_title.includes("새우 볶음밥"));
    assert.equal(rec.status, "blocked");
    assert.equal(rec.gate.can_send, false);
    assert.ok(rec.gate.reasons.some((r) => r.code === "safety_conflict"));
    assert.equal(rec.translations, null);
    assert.throws(() => sendTask(rec), (err: unknown) => err instanceof PipelineError && err.code === "blocked");
    // Even if the manager ticks "safety reviewed", the conflict still blocks
    const acked = ackSafety(rec);
    assert.equal(acked.gate.can_send, false);
    assert.equal(acked.status, "blocked");
  });

  await test("Grounding guard blocks hallucinated ingredient/quantity/time from an LLM draft", async () => {
    const g = checkGrounding(HALLUCINATION_DEMO.source, {
      tasks: [
        { title_ko: "김치찌개 한 솥 끓이기", item: "김치찌개", quantity: { raw: "한 솥", value: 1, unit: "솥" }, deadline: { raw: "6시 전", time: null } },
        { title_ko: "돼지고기 2kg 추가", item: "돼지고기", quantity: { raw: "2kg", value: 2, unit: "kg" } },
        { title_ko: "김치찌개 20분 더 끓이기", item: "김치찌개", deadline: { raw: "20분", time: "20:00" }, location: "냉장고 2층" },
      ],
    });
    assert.equal(g.ok, false);
    const msgs = g.violations.map((v) => `${v.field}:${v.value}:${v.message}`).join(" | ");
    assert.ok(msgs.includes("돼지고기"), msgs);
    assert.ok(msgs.includes("2kg") || msgs.includes("2"), msgs);
    assert.ok(msgs.includes("20:00") || msgs.includes("20분"), msgs);
    assert.ok(msgs.includes("냉장고 2층"), msgs);
    const ok = checkGrounding(HALLUCINATION_DEMO.source, {
      tasks: [
        { title_ko: "김치찌개 한 솥 끓이기", item: "김치찌개", quantity: { raw: "한 솥", value: 1, unit: "솥" }, deadline: { raw: "6시 전", time: null } },
      ],
    });
    assert.equal(ok.ok, true, JSON.stringify(ok.violations));
  });

  await test("Direct input: missing quantity and '한 바가지' become clarification questions (never invented)", async () => {
    const a = parseInstruction("김치찌개 끓여 놔");
    assert.equal(a.tasks.length, 1);
    assert.ok(a.ambiguities.some((x) => x.kind === "quantity"), JSON.stringify(a.ambiguities));
    const b = parseInstruction("양파 한 바가지 썰어서 냉장고 1층에 넣어");
    const unitAmb = b.ambiguities.find((x) => x.kind === "unit");
    assert.ok(unitAmb, JSON.stringify(b.ambiguities));
    assert.equal(unitAmb!.term, "바가지");
    assert.equal(b.tasks[0].quantity?.value, 1);
    assert.equal(b.tasks[0].quantity?.raw, "한 바가지");
    const c = parseInstruction("양파 두 박스 썰어서 냉장고 2층에 넣어");
    assert.equal(c.ambiguities.filter((x) => x.kind === "unit").length, 1);
  });

  await test("Seed state: 3 interactive scenarios + 1 completed card", async () => {
    const state = await buildSeedState();
    assert.equal(state.tasks.length, 4);
    const byKey = Object.fromEntries(state.tasks.map((t) => [t.scenario_key, t]));
    assert.equal(byKey["galbi-thaw"].status, "needs_clarification");
    assert.equal(byKey["onion-kimchi"].status, "needs_clarification");
    assert.equal(byKey["allergy-conflict"].status, "blocked");
    const done = byKey[COMPLETED_SAMPLE.key];
    assert.equal(done.status, "completed");
    assert.ok(done.confirmations.some((c) => c.passed));
    assert.equal(done.structured.tasks.every((t) => done.checks[t.id] === true), true);
    assert.equal(done.gate.can_send, true);
    assert.equal(done.structured.safety.length, 0);
    assert.equal(done.translations !== null, true);
  });

  await test("Verification failure blocks sending (fail-closed) when a translation drops a number", async () => {
    const rec = await createTaskRecord({ sourceText: s2.source, unitDict: [], parseOptions: s2.parseOptions });
    const out = await clarifyAll(rec, s2.presets);
    let r = ackSafety(out.record);
    // Simulate a corrupted translation that dropped "20 kg"
    r.translations!.vi.steps[0].quantity_text = "2 thùng";
    const { verifyTranslation } = await import("../src/lib/verify");
    r.verification!.vi = verifyTranslation(r.structured, r.translations!.vi);
    const { recalcRecord } = await import("../src/lib/pipeline");
    r.status = "needs_clarification";
    r = recalcRecord(r);
    assert.equal(r.verification!.vi.ok, false);
    assert.ok(r.gate.reasons.some((x) => x.code === "verification_failed"));
    assert.throws(() => sendTask(r), (err: unknown) => err instanceof PipelineError && err.code === "blocked");
  });

  await test("CTO review regressions: allergy conflicts in one clause, allergy phrasing, unspecified allergen", async () => {
    // ① same clause without a comma: "새우 알레르기 … 새우 볶음밥 10인분 만들어"
    const one = await createTaskRecord({ sourceText: "새우 알레르기 손님 있는데 새우 볶음밥 10인분 만들어", unitDict: [], parseOptions: {} });
    assert.ok(one.structured.safety_conflicts.length > 0, "same-clause conflict must be detected");
    assert.equal(one.status, "blocked");
    assert.throws(() => sendTask(one), (err: unknown) => err instanceof PipelineError && err.code === "blocked");

    // ② "땅콩에 알레르기 있는 손님" — particle between allergen and 알레르기
    const two = parseInstruction("땅콩에 알레르기 있는 손님 있으니까 땅콩 볶음 10인분 만들어 놔");
    assert.equal(two.safety.find((s) => s.kind === "allergy")?.allergen, "땅콩");
    assert.ok(two.safety_conflicts.length > 0);

    // ③ allergy mentioned but allergen not identifiable → clarification (fail-closed), not a silent pass
    const rec = await createTaskRecord({ sourceText: "오늘 알레르기 손님 있으니까 양파 2kg 썰어서 냉장고에 넣어", unitDict: [], parseOptions: {} });
    const safetyAmb = rec.structured.ambiguities.find((a) => a.kind === "safety");
    assert.ok(safetyAmb, JSON.stringify(rec.structured.ambiguities));
    assert.equal(rec.gate.can_send, false);
    const clarified = (await clarifyTask(rec, [], safetyAmb!.id, "땅콩")).record;
    assert.equal(clarified.structured.safety.find((s) => s.kind === "allergy")?.allergen, "땅콩");
  });

  await test("CTO review regressions: 500g / 120인분 / 6시 30분 / 밤 12시 / multi-task clauses", () => {
    const g = parseInstruction("양념 500g 넣고 재워");
    assert.equal(g.tasks[0].quantity?.value, 500);
    assert.equal(g.tasks[0].quantity?.unit, "g");

    const k = parseInstruction("김치찌개 120인분 끓여 놔");
    assert.equal(k.tasks[0].quantity?.value, 120);

    const t = parseInstruction("6시 30분 전에 끝내고 양파 2kg 썰어");
    assert.equal(t.tasks[0].quantity?.value, 2);
    assert.equal(t.tasks[0].item, "양파");
    const timeAmb = t.ambiguities.find((a) => a.kind === "time");
    assert.ok(timeAmb, JSON.stringify(t.ambiguities));
    assert.equal(t.tasks[0].deadline?.time, null);
    assert.equal(t.tasks[0].deadline?.minute, 30);

    const night = parseInstruction("밤 12시까지 양파 썰어");
    assert.equal(night.tasks[0].deadline?.time, "00:00");
    assert.equal(night.tasks[0].item, "양파");

    const multiQty = parseInstruction("양파 2kg, 감자 3kg 썰어");
    assert.equal(multiQty.tasks.length, 2);
    assert.deepEqual(multiQty.tasks.map((x) => [x.item, x.quantity?.value]), [["양파", 2], ["감자", 3]]);

    const multiAct = parseInstruction("양파 썰고 감자 볶아");
    assert.equal(multiAct.tasks.length, 2);
    assert.deepEqual(multiAct.tasks.map((x) => x.action_ko), ["썰기", "볶기"]);
  });

  await test("CTO review regressions: verify token boundaries, prohibition wording, 3-option read-back", async () => {
    const rec = await createTaskRecord({ sourceText: s2.source, unitDict: [], parseOptions: s2.parseOptions });
    const out = await clarifyAll(rec, s2.presets);
    let r = ackSafety(out.record);
    const { verifyTranslation } = await import("../src/lib/verify");
    // "12 thùng (20 kg)" must NOT satisfy the expected value 2
    const badQty = structuredClone(r.translations!.vi);
    badQty.steps[0].quantity_text = "12 thùng (20 kg)";
    assert.equal(verifyTranslation(r.structured, badQty).ok, false);
    // allergy sentence without a prohibition must NOT pass even though the allergen name is present
    const badAl = structuredClone(r.translations!.vi);
    const alIdx = badAl.safety.findIndex((x) => x.id === r.structured.safety.find((s) => s.kind === "allergy")!.id);
    badAl.safety[alIdx].text = "Dùng đậu phộng thoải mái.";
    assert.equal(verifyTranslation(r.structured, badAl).ok, false);
    // every read-back question has 3 options, and converted-quantity distractors mirror the correct format
    for (const lang of ["vi", "zh"] as const) {
      for (const q of r.readback![lang]) {
        assert.equal(q.options.length, 3, `${lang} ${q.id}`);
        assert.ok(q.options.some((o) => o.id === q.correct));
      }
    }
    const qtyQ = r.readback!.vi.find((q) => q.fact === "quantity")!;
    assert.equal(qtyQ.options.every((o) => o.label.includes("(")), true, JSON.stringify(qtyQ.options));

    // Scenario A: fire & hygiene questions are distinct and each has 3 options
    const s1 = DEMO_SCENARIOS.find((x) => x.key === "galbi-thaw")!;
    const rec1 = await createTaskRecord({ sourceText: s1.source, unitDict: [], parseOptions: s1.parseOptions });
    const unclear = rec1.structured.ambiguities.find((a) => a.kind === "vague")!;
    const c1 = ackSafety((await clarifyTask(rec1, [], unclear.id, s1.presets[0]?.answer ?? "뼈구이 1kg당 양념 100g")).record);
    const viQ = c1.readback!.vi;
    const safetyQs = viQ.filter((q) => q.is_safety);
    assert.equal(safetyQs.length, 2);
    assert.notEqual(safetyQs[0].prompt, safetyQs[1].prompt);
    assert.equal(safetyQs.every((q) => q.options.length === 3), true);
  });

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} tests passed`);
  if (failed.length) {
    console.error("FAILED:", failed.map((f) => `${f.name}: ${f.detail}`).join("\n"));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
