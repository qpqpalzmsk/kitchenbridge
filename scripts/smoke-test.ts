/**
 * KitchenBridge smoke test — run with `npm test` (tsx scripts/smoke-test.ts)
 * Exercises the deterministic core: parse → clarify → fail-closed gate →
 * readback (wrong → re-explain → pass) → checks → questions → guard.
 */
import assert from "node:assert/strict";
import {
  COMPLETED_SAMPLE,
  DEMO_SCENARIOS,
  HALLUCINATION_DEMO,
  getScenario,
  scenarioParseOptions,
  scenarioPresets,
  scenarioSource,
} from "../src/lib/demo-data";
import { checkGrounding, groundingFields } from "../src/lib/guard";
import { parseInstruction } from "../src/lib/parser";
import {
  PipelineError,
  ackSafety,
  answerQuestion,
  askQuestion,
  canAutoGrade,
  clarifyTask,
  completedByRule,
  createTaskRecord,
  gradeReadback,
  sendTask,
  toggleTaskCheck,
  workerPassed,
} from "../src/lib/pipeline";
import { publicState, publicTask } from "../src/lib/public";
import { buildSeedState } from "../src/lib/seed";
import { normalizeState, peekState } from "../src/lib/store";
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
    assert.ok(titles[0].includes("갈비") && titles[0].includes("해동"), titles[0]);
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
    const out = await clarifyTask(rec, [], vague!.id, "갈비 1kg당 양념 100g");
    rec = out.record;
    assert.equal(rec.structured.ambiguities.every((a) => a.resolved), true);
    assert.ok(rec.structured.tasks.some((t) => (t.note_ko ?? "").includes("갈비 1kg당 양념 100g")));
    assert.ok(rec.translations && rec.verification!.vi.ok && rec.verification!.zh.ok, JSON.stringify(rec.verification?.vi.issues));
    assert.ok(rec.translations!.vi.steps[0].title.includes("sườn"), rec.translations!.vi.steps[0].title);
    assert.ok(rec.translations!.zh.steps[0].title.includes("排骨"), rec.translations!.zh.steps[0].title);
    assert.ok((rec.translations!.vi.steps[1].note_text ?? "").includes("sườn"), rec.translations!.vi.steps[1].note_text ?? "");
    assert.ok((rec.translations!.zh.steps[1].note_text ?? "").includes("排骨"), rec.translations!.zh.steps[1].note_text ?? "");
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
    assert.equal(done.structured.tasks.every((t) => Boolean(done.checks[t.id])), true);
    assert.equal(done.structured.tasks.every((t) => done.checks[t.id].worker_id === "vi-seed-worker"), true);
    assert.equal(done.gate.can_send, true);
    assert.equal(done.structured.safety.length, 0);
    assert.equal(done.translations !== null, true);
    assert.equal(done.seeded, true);
    assert.equal(byKey["onion-kimchi"].seeded, true);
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
    const c1 = ackSafety((await clarifyTask(rec1, [], unclear.id, s1.presets[0]?.answer ?? "갈비 1kg당 양념 100g")).record);
    const viQ = c1.readback!.vi;
    const safetyQs = viQ.filter((q) => q.is_safety);
    assert.equal(safetyQs.length, 2);
    assert.notEqual(safetyQs[0].prompt, safetyQs[1].prompt);
    assert.equal(safetyQs.every((q) => q.options.length === 3), true);
  });

  await test("Round-2 hardening: answer key never leaves the server (publicTask) + options rotate after a wrong answer", async () => {
    let rec = await createTaskRecord({ sourceText: s2.source, unitDict: [], parseOptions: s2.parseOptions });
    rec = (await clarifyAll(rec, s2.presets)).record;
    rec = ackSafety(rec);
    rec = sendTask(rec);
    // full record HAS the key
    assert.ok(rec.readback!.vi.every((q) => typeof q.correct === "string" && q.explain.length > 0));
    // public view strips correct / explain / explain_ko everywhere (JSON-level check)
    const pub = publicTask(rec);
    const json = JSON.stringify(pub);
    assert.equal(/"correct"\s*:/.test(json), false, "no correct key in public task JSON");
    assert.equal(/"explain(_ko)?"\s*:/.test(json), false, "no explain keys in public task JSON");
    assert.ok(pub.readback!.vi[0].options.length === 3);
    const statePub = publicState({ ...(await buildSeedState(1)) });
    const stateReadbackJson = JSON.stringify(statePub.tasks.map((t) => t.readback));
    assert.equal(/"correct"\s*:/.test(stateReadbackJson), false, "no correct key in public state readback JSON");
    assert.equal(/"explain(_ko)?"\s*:/.test(stateReadbackJson), false, "no explain keys in public state readback JSON");

    // wrong attempt → corrections only THEN carry the explanation + correct label; options rotate
    const before = rec.readback!.vi.map((q) => ({ id: q.id, correct: q.correct, correctLabel: q.options.find((o) => o.id === q.correct)!.label, labels: q.options.map((o) => o.label) }));
    const wrong = before[0].correct === "o0" ? "o1" : "o0";
    const g1 = gradeReadback(rec, "vi", before.map((q, i) => ({ question_id: q.id, option_id: i === 0 ? wrong : q.correct })), "Nguyễn Văn A (가상)", { workerId: "vi-A" });
    assert.equal(g1.result.passed, false);
    assert.equal(g1.result.corrections.length, 1);
    assert.equal(g1.result.corrections[0].correct_label, before[0].correctLabel);
    assert.equal("correct_option_id" in g1.result.corrections[0], false, "corrections must not expose an option id key");
    assert.equal("correct" in g1.result.corrections[0], false);
    const after = g1.record.readback!.vi;
    assert.notEqual(after[0].correct, before[0].correct, "option ids rotate after a wrong answer");
    assert.deepEqual(after[0].options.map((o) => o.label).sort(), [...before[0].labels].sort(), "same option labels after rotation");
    assert.equal(after[0].options.find((o) => o.id === after[0].correct)!.label, before[0].correctLabel, "key follows the rotated option");

    // retry using the rotated key passes and returns NO corrections
    const g2 = gradeReadback(g1.record, "vi", after.map((q) => ({ question_id: q.id, option_id: q.correct })), "Nguyễn Văn A (가상)", { workerId: "vi-A" });
    assert.equal(g2.result.passed, true);
    assert.equal(g2.result.corrections.length, 0);
    assert.equal(g2.result.worker_id, "vi-A");
  });

  await test("Round-2 hardening: per-worker read-back, one tick per item (who+when), no check before your own pass", async () => {
    let rec = await createTaskRecord({ sourceText: s2.source, unitDict: [], parseOptions: s2.parseOptions });
    rec = (await clarifyAll(rec, s2.presets)).record;
    rec = ackSafety(rec);
    rec = sendTask(rec);
    const items = rec.structured.tasks.map((t) => t.id);
    const qs = rec.readback!.vi;

    // Worker B has NOT passed → cannot tick
    assert.throws(() => toggleTaskCheck(rec, items[0], true, "vi-B"), (e: unknown) => e instanceof PipelineError && e.code === "readback_required");

    // Worker A passes → A can tick item 0; task becomes understood, not completed
    const a = gradeReadback(rec, "vi", qs.map((q) => ({ question_id: q.id, option_id: q.correct })), "Nguyễn Văn A (가상)", { workerId: "vi-A" });
    rec = a.record;
    assert.equal(rec.status, "understood");
    assert.equal(workerPassed(rec, "vi-A"), true);
    assert.equal(workerPassed(rec, "vi-B"), false);
    rec = toggleTaskCheck(rec, items[0], true, "vi-A");
    assert.equal(rec.checks[items[0]].worker_id, "vi-A");
    assert.ok(rec.checks[items[0]].at);
    assert.equal(rec.status, "understood", "not completed while item 1 is unchecked");
    // another worker cannot untick A's item
    assert.throws(() => toggleTaskCheck(rec, items[0], false, "vi-X"), (e: unknown) => e instanceof PipelineError && e.code === "not_checker");

    // Worker B passes (independent attempt number) and ticks item 1 → completed
    const zq = rec.readback!.zh;
    const b = gradeReadback(rec, "zh", zq.map((q) => ({ question_id: q.id, option_id: q.correct })), "王伟 (가상)", { workerId: "zh-B" });
    rec = b.record;
    assert.equal(b.result.attempt, 1, "attempt is counted per worker+lang");
    assert.equal(workerPassed(rec, "zh-B"), true);
    rec = toggleTaskCheck(rec, items[1], true, "zh-B");
    assert.equal(rec.checks[items[1]].worker_id, "zh-B");
    assert.equal(completedByRule(rec), true);
    assert.equal(rec.status, "completed");
    assert.equal(rec.confirmations.filter((c) => c.passed).length, 2, "both workers keep their own confirmation");

    // B cannot untick A's item; A can untick their own → back to understood
    assert.throws(() => toggleTaskCheck(rec, items[0], false, "zh-B"), (e: unknown) => e instanceof PipelineError && e.code === "not_checker");
    rec = toggleTaskCheck(rec, items[0], false, "vi-A");
    assert.equal(rec.checks[items[0]], undefined);
    assert.equal(rec.status, "understood");
  });

  await test("Round-2 hardening: demo auto-grading is limited to seeded demo tasks and can be disabled by env", async () => {
    const seeded = await createTaskRecord({ sourceText: s2.source, unitDict: [], parseOptions: s2.parseOptions, scenarioKey: "onion-kimchi", seeded: true });
    const typed = await createTaskRecord({ sourceText: s2.source, unitDict: [], parseOptions: s2.parseOptions, scenarioKey: "onion-kimchi" });
    assert.equal(canAutoGrade(seeded, true), true);
    assert.equal(canAutoGrade(typed, true), false, "manager-typed task (even with a scenario_key) is never auto-answered");
    assert.equal(canAutoGrade(seeded, false), false, "non-demo store cannot auto-answer");
    const prev = process.env.KITCHENBRIDGE_DEMO_AUTO;
    process.env.KITCHENBRIDGE_DEMO_AUTO = "0";
    assert.equal(canAutoGrade(seeded, true), false, "KITCHENBRIDGE_DEMO_AUTO=0 disables auto-grading");
    if (prev === undefined) delete process.env.KITCHENBRIDGE_DEMO_AUTO;
    else process.env.KITCHENBRIDGE_DEMO_AUTO = prev;
  });

  await test("Round-2 hardening: v1 state migration (boolean checks → {worker_id, at}) and read-only peekState", async () => {
    const fs = await import("node:fs/promises");
    const os = await import("node:os");
    const path = await import("node:path");
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "kb-test-"));
    const tmpFile = path.join(tmpDir, "state.json");
    const prevFile = process.env.KITCHENBRIDGE_DATA_FILE;
    process.env.KITCHENBRIDGE_DATA_FILE = tmpFile;
    try {
      assert.equal(await peekState(), null, "missing file → null");
      await assert.rejects(fs.access(tmpFile), "peekState must NOT create the state file");

      const v1 = {
        version: 1,
        store: { id: "demo", name: "Demo", demo: true },
        unit_dict: [],
        initialized_at: new Date().toISOString(),
        reset_count: 0,
        tasks: [
          {
            id: "t1", scenario_key: null, scenario_title: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
            source_text: "x", structured: { source_text: "x", tasks: [], safety: [], ambiguities: [], safety_conflicts: [], grounding: { numbers_in_source: [], violations: [] }, parser: "deterministic", parser_note: null },
            translations: null, verification: null, readback: null, ack: { safety_reviewed: false }, status: "understood", sent_at: null, understood_at: null, completed_at: null,
            confirmations: [{ id: "c1", member_name: "A", lang: "vi", answers: [], passed: true, wrong_count: 0, attempt: 1, created_at: new Date().toISOString() }],
            questions: [], checks: { i1: true, i2: false }, gate: { can_send: true, reasons: [] }, audit: [],
          },
        ],
      };
      const migrated = normalizeState(v1);
      assert.equal(migrated.version, 2);
      assert.equal(migrated.tasks[0].seeded, false);
      assert.equal(migrated.tasks[0].confirmations[0].worker_id, "legacy-vi");
      assert.equal(migrated.tasks[0].checks.i1.worker_id, "legacy-vi");
      assert.equal(typeof migrated.tasks[0].checks.i1.at, "string");
      assert.equal("i2" in migrated.tasks[0].checks, false, "false ticks are dropped");
      await fs.writeFile(tmpFile, JSON.stringify(v1));
      const peeked = await peekState();
      assert.ok(peeked && peeked.version === 2 && peeked.tasks.length === 1);
    } finally {
      if (prevFile === undefined) delete process.env.KITCHENBRIDGE_DATA_FILE;
      else process.env.KITCHENBRIDGE_DATA_FILE = prevFile;
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  await test("Round-2 hardening: grounding diff flags invented fields (돼지고기/20:00/냉장고 2층) and keeps source fields grounded", async () => {
    const g = checkGrounding(HALLUCINATION_DEMO.source, {
      tasks: [
        { title_ko: "김치찌개 한 솥 끓이기", item: "김치찌개", quantity: { raw: "한 솥", value: 1, unit: "솥" }, deadline: { raw: "6시 전", time: null } },
        { title_ko: "돼지고기 2kg 추가", item: "돼지고기", quantity: { raw: "2kg", value: 2, unit: "kg" } },
        { title_ko: "김치찌개 20분 더 끓이기", item: "김치찌개", deadline: { raw: "20분", time: "20:00" }, location: "냉장고 2층" },
      ],
    });
    const diff = groundingFields(HALLUCINATION_DEMO.source, {
      tasks: [
        { title_ko: "김치찌개 한 솥 끓이기", item: "김치찌개", quantity: { raw: "한 솥", value: 1, unit: "솥" }, deadline: { raw: "6시 전", time: null } },
        { title_ko: "돼지고기 2kg 추가", item: "돼지고기", quantity: { raw: "2kg", value: 2, unit: "kg" } },
        { title_ko: "김치찌개 20분 더 끓이기", item: "김치찌개", deadline: { raw: "20분", time: "20:00" }, location: "냉장고 2층" },
      ],
    }, g.violations);
    const bad = diff.filter((f) => !f.grounded).map((f) => f.value);
    const good = diff.filter((f) => f.grounded).map((f) => f.value);
    assert.ok(bad.includes("돼지고기"), JSON.stringify(diff));
    assert.ok(bad.includes("20분") || bad.includes("20:00"), JSON.stringify(diff));
    assert.ok(bad.includes("냉장고 2층"), JSON.stringify(diff));
    assert.ok(good.includes("김치찌개"), JSON.stringify(diff));
    assert.ok(good.includes("한 솥"), JSON.stringify(diff));
    assert.ok(good.includes("6시 전"), JSON.stringify(diff));
    const blockedFields = diff.filter((f) => !f.grounded).length;
    assert.ok(blockedFields >= 3);
  });

  await test("Round-2 hardening: Amplify adapter — read is passive, save keeps answer keys out of task_translations, writes tasks.meta + task_checks", async () => {
    const prev = { ...process.env };
    process.env.DATA_BACKEND = "amplify";
    process.env.AMPLIFY_BACKEND_URL = "https://example.backend.amplify.app";
    process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_test";
    process.env.KB_ACCESS_TOKEN = "test-token";
    const calls: { method: string; path: string; body: unknown; prefer?: string }[] = [];
    const origFetch = global.fetch;
    const jsonRes = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
    global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const path = url.split("/rest/")[1] ?? url;
      const method = init?.method ?? "GET";
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, path, body, prefer: headers.Prefer ?? headers.prefer });
      if (path.startsWith("stores?")) return jsonRes([{ id: "store-1", name: "Demo", default_worker_lang: "vi" }]);
      if (path.startsWith("tasks?")) return jsonRes([]);
      if (path.startsWith("task_translations?")) return jsonRes([]);
      if (path.startsWith("task_readback_keys?")) return jsonRes([]);
      if (path.startsWith("confirmations?")) return jsonRes([]);
      if (path.startsWith("questions?")) return jsonRes([]);
      if (path.startsWith("unit_dicts?")) return jsonRes([]);
      if (path.startsWith("task_checks?")) return jsonRes([]);
      return jsonRes([]);
    }) as typeof fetch;
    try {
      const { amplifyLoadState, amplifySaveState, amplifyHealthPing } = await import("../src/lib/amplify-data");
      // 1) read is passive: only SELECTs, no POST/PATCH/DELETE
      const st = await amplifyLoadState();
      assert.equal(st.store.id, "store-1");
      assert.equal(calls.every((c) => c.method === "GET"), true, JSON.stringify(calls.map((c) => c.method + " " + c.path)));
      const ping = await amplifyHealthPing();
      assert.equal(ping.ok, true);
      assert.equal(calls.filter((c) => c.method !== "GET").length, 0, "health ping never writes");

      // 2) save: tasks.structured has ONLY instruction, meta carries seeded/gate, readback keys go to task_readback_keys
      calls.length = 0;
      let rec = await createTaskRecord({ sourceText: s2.source, unitDict: [], parseOptions: s2.parseOptions, scenarioKey: "onion-kimchi", seeded: true });
      rec = (await clarifyAll(rec, s2.presets)).record;
      rec = ackSafety(rec);
      rec = sendTask(rec);
      const qs = rec.readback!.vi;
      const graded = gradeReadback(rec, "vi", qs.map((q) => ({ question_id: q.id, option_id: q.correct })), "Nguyễn Văn A (가상)", { workerId: "vi-A" });
      rec = graded.record;
      rec = toggleTaskCheck(rec, rec.structured.tasks[0].id, true, "vi-A");
      const state = { version: 2, store: { id: "store-1", name: "Demo", demo: true }, unit_dict: [], tasks: [rec], initialized_at: new Date().toISOString(), reset_count: 0 };
      await amplifySaveState(state as Parameters<typeof amplifySaveState>[0]);

      const taskPost = calls.find((c) => c.method === "POST" && c.path.startsWith("tasks?") && c.path.includes("on_conflict=id"));
      assert.ok(taskPost, "tasks POST");
      const tb = taskPost!.body as { structured: Record<string, unknown>; meta: Record<string, unknown> };
      assert.deepEqual(Object.keys(tb.structured), ["instruction"], "structured holds only the instruction");
      assert.equal(tb.meta.seeded, true);
      assert.ok(tb.meta.gate && tb.meta.verification);

      const trPosts = calls.filter((c) => c.method === "POST" && c.path === "task_translations?on_conflict=task_id%2Clang");
      assert.equal(trPosts.length, 2);
      for (const c of trPosts) {
        const b = c.body as { readback: Record<string, unknown>[] };
        assert.ok(Array.isArray(b.readback) && b.readback.length > 0);
        assert.equal(JSON.stringify(b.readback).includes("\"correct\""), false, "readback in task_translations has no answer key");
        assert.equal(JSON.stringify(b.readback).includes("\"explain\""), false);
      }
      const keyPosts = calls.filter((c) => c.method === "POST" && c.path === "task_readback_keys?on_conflict=task_id%2Clang");
      assert.equal(keyPosts.length, 2);
      const viKey = keyPosts.find((c) => (c.body as { lang: string }).lang === "vi")!.body as { keys: Record<string, { correct: string }> };
      assert.ok(viKey.keys[qs[0].id].correct === qs[0].correct);

      const checkPost = calls.find((c) => c.method === "POST" && c.path.startsWith("task_checks?") && c.path.includes("on_conflict=task_id%2Ctask_item_id"));
      assert.ok(checkPost, "task_checks POST");
      const ck = (checkPost!.body as { worker_id: string; task_item_id: string }[])[0];
      assert.equal(ck.worker_id, "vi-A");
      const confPost = calls.find((c) => c.method === "POST" && c.path === "confirmations");
      assert.ok(confPost, "confirmations POST");
      const confOrder = calls.findIndex((c) => c.path === "confirmations");
      const checkOrder = calls.findIndex((c) => c.path.startsWith("task_checks?") && c.method === "POST");
      assert.ok(confOrder < checkOrder, "confirmations are written before task_checks (DB trigger requires the passed confirmation)");
      assert.equal((confPost!.body as { worker_id: string }).worker_id, "vi-A");
    } finally {
      global.fetch = origFetch;
      for (const k of Object.keys(process.env)) if (!(k in prev)) delete process.env[k];
      Object.assign(process.env, prev);
    }
  });


  // =========================================================================
  // English mode (EN default) — English-source parser, pipeline, guard, seed
  // =========================================================================

  const HANGUL_ALL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3\ua960-\ua97f\ud7b0-\ud7ff\uffa0-\uffdc]/;
  function hangulStrings(value: unknown, path = "$", out: string[] = []): string[] {
    if (typeof value === "string") {
      if (HANGUL_ALL.test(value)) out.push(`${path}: ${value.slice(0, 60)}`);
    } else if (Array.isArray(value)) {
      value.forEach((v, i) => hangulStrings(v, `${path}[${i}]`, out));
    } else if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) hangulStrings(v, `${path}.${k}`, out);
    }
    return out;
  }
  const s1en = scenarioSource(s1, "en");
  const s2en = scenarioSource(s2, "en");
  const s3en = scenarioSource(s3, "en");
  const s1enOpts = scenarioParseOptions(s1, "en");
  const s2enOpts = scenarioParseOptions(s2, "en");

  await test("EN Scenario B: English instruction → Slice onions (two boxes) + Boil kimchi stew (one pot), 3 ambiguities (box · pot · 6 o'clock) + peanut allergy, zero Hangul", async () => {
    const r = parseInstruction(s2en, [], s2enOpts);
    assert.equal(r.tasks.length, 2, JSON.stringify(r.tasks.map((t) => t.title_ko)));
    assert.equal(r.tasks[0].action_code, "slice");
    assert.equal(r.tasks[0].item, "onions");
    assert.equal(r.tasks[0].quantity?.value, 2);
    assert.equal(r.tasks[0].quantity?.unit, "box");
    assert.equal(r.tasks[0].location, "fridge shelf 2");
    assert.equal(r.tasks[1].action_code, "boil");
    assert.equal(r.tasks[1].item, "kimchi stew");
    assert.equal(r.tasks[1].quantity?.unit, "pot");
    assert.equal(r.tasks[1].deadline?.raw, "6 o'clock");
    assert.equal(r.tasks[1].deadline?.needs_am_pm, true);
    assert.equal(r.tasks[1].deadline?.time, null);
    assert.deepEqual(r.ambiguities.map((a) => a.kind).sort(), ["time", "unit", "unit"]);
    const boxAmb = r.ambiguities.find((a) => a.kind === "unit" && a.term === "box")!;
    assert.equal(boxAmb.base_unit, "kg");
    assert.ok(boxAmb.question_ko.includes("1 box of onions"), boxAmb.question_ko);
    const potAmb = r.ambiguities.find((a) => a.term === "pot")!;
    assert.equal(potAmb.base_unit, "serving");
    const timeAmb = r.ambiguities.find((a) => a.kind === "time")!;
    assert.ok(timeAmb.suggestions.includes("today before 18:00"), JSON.stringify(timeAmb.suggestions));
    assert.equal(r.safety.length, 1);
    assert.equal(r.safety[0].allergen, "peanut");
    assert.equal(r.safety_conflicts.length, 0);
    // "never serve anything that contains peanuts" is NOT a task
    assert.equal(r.tasks.some((t) => /serve/i.test(t.title_ko)), false, JSON.stringify(r.tasks.map((t) => t.title_ko)));
    assert.deepEqual(hangulStrings(r), [], "EN structured JSON must contain no Hangul");
  });

  await test("EN Scenario B: clarify → unit dictionary (1 box = 10 kg, 1 pot = 30 servings) → verified vi/zh translations + 3 read-back questions", async () => {
    let rec = await createTaskRecord({ sourceText: s2en, unitDict: [], parseOptions: s2enOpts, scenarioKey: "onion-kimchi", seeded: true });
    const out = await clarifyAll(rec, scenarioPresets(s2, "en"));
    rec = out.record;
    assert.equal(out.dict.length, 2, JSON.stringify(out.dict));
    assert.equal(out.dict[0].label, "1 box = 10 kg (onions)");
    assert.equal(out.dict[1].label, "1 pot = 30 servings (kimchi stew)");
    const t1 = rec.structured.tasks[0];
    assert.deepEqual(t1.quantity?.normalized, { value: 20, unit: "kg", note: "1 box = 10 kg" });
    const t2 = rec.structured.tasks[1];
    assert.deepEqual(t2.quantity?.normalized, { value: 30, unit: "serving", note: "1 pot = 30 servings" });
    assert.equal(t2.deadline?.time, "18:00");
    assert.equal(rec.structured.ambiguities.every((a) => a.resolved), true);
    assert.ok(rec.translations && rec.verification && rec.readback);
    assert.equal(rec.verification.vi.ok, true, rec.verification.vi.issues.join("; "));
    assert.equal(rec.verification.zh.ok, true, rec.verification.zh.issues.join("; "));
    assert.ok(rec.translations!.vi.steps[0].title.includes("hành tây"), rec.translations!.vi.steps[0].title);
    assert.ok(rec.translations!.vi.steps[0].quantity_text?.includes("2 thùng (20 kg)"), rec.translations!.vi.steps[0].quantity_text ?? "");
    assert.ok(rec.translations!.zh.steps[0].quantity_text?.includes("2箱 (20公斤)"), rec.translations!.zh.steps[0].quantity_text ?? "");
    assert.ok(rec.translations!.vi.steps[1].quantity_text?.includes("1 nồi (30 phần)"), rec.translations!.vi.steps[1].quantity_text ?? "");
    assert.ok(rec.translations!.vi.steps[0].deadline_text?.includes("Trước 18:00"), rec.translations!.vi.steps[0].deadline_text ?? "");
    assert.ok(rec.translations!.vi.steps[0].location_text?.includes("Tủ lạnh ngăn 2"), rec.translations!.vi.steps[0].location_text ?? "");
    assert.equal(rec.translations!.vi.engine, "deterministic");
    assert.equal(rec.translations!.zh.engine, "deterministic");
    assert.ok(rec.translations!.vi.safety[0].text.includes("đậu phộng"));
    assert.ok(rec.translations!.zh.safety[0].text.includes("花生"));
    assert.equal(rec.readback!.vi.length, 3);
    assert.equal(rec.readback!.vi[0].fact, "safety");
    assert.ok(rec.readback!.vi[0].prompt_ko.startsWith("Which ingredient must NEVER be served"), rec.readback!.vi[0].prompt_ko);
    assert.equal(rec.readback!.vi[1].prompt_ko, "How many boxes of ‘onions’?");
    assert.equal(rec.gate.can_send, false);
    assert.ok(rec.gate.reasons.every((r) => !HANGUL_ALL.test(r.text)), JSON.stringify(rec.gate.reasons));
    rec = ackSafety(rec);
    assert.equal(rec.gate.can_send, true, rec.gate.reasons.map((r) => r.text).join(" "));
    // latin words left in vi/zh outputs should be only allowed tokens (numbers, kg/kg, L, EN:, Tủ... native words)
    const viText = rec.translations!.vi.steps.map((x) => [x.title, x.quantity_text, x.location_text].filter(Boolean).join(" | ")).join(" || ");
    for (const bad of ["onions", "kimchi stew", "fridge shelf", "servings", "boxes", " pot"]) {
      assert.equal(viText.includes(bad), false, `untranslated English leaked into vi: ${bad} :: ${viText}`);
    }
  });

  await test("EN Scenario A: 3 tasks (galbi 5 kg / seasoning 'as needed' + 30 minutes / portion 1 serving on fridge shelf 1), fire + hygiene safety; freezer is an origin, not a location", async () => {
    const r = parseInstruction(s1en, [], s1enOpts);
    assert.equal(r.tasks.length, 3, JSON.stringify(r.tasks.map((t) => t.title_ko)));
    assert.equal(r.tasks[0].item, "galbi");
    assert.equal(r.tasks[0].action_code, "thaw");
    assert.equal(r.tasks[0].quantity?.value, 5);
    assert.equal(r.tasks[0].quantity?.unit, "kg");
    assert.equal(r.tasks[0].location, null, "freezer is the origin → no location");
    assert.equal(r.tasks[1].item, "seasoning ingredients");
    assert.equal(r.tasks[1].duration_ko, "30 minutes");
    assert.equal(r.tasks[1].quantity, null);
    assert.equal(r.tasks[2].location, "fridge shelf 1");
    assert.equal(r.tasks[2].quantity?.value, 1);
    assert.equal(r.tasks[2].quantity?.unit, "serving");
    assert.deepEqual(r.safety.map((x) => x.kind).sort(), ["fire", "hygiene"]);
    assert.equal(r.ambiguities.length, 1);
    assert.equal(r.ambiguities[0].kind, "vague");
    assert.equal(r.ambiguities[0].term, "as needed");
    assert.equal(r.tasks.some((t) => t.action_code === "wash"), false, "wash your hands is safety, not a task");
    assert.deepEqual(hangulStrings(r), []);
    let rec = await createTaskRecord({ sourceText: s1en, unitDict: [], parseOptions: s1enOpts });
    rec = (await clarifyAll(rec, scenarioPresets(s1, "en"))).record;
    assert.ok((rec.structured.tasks[1].note_ko ?? "").includes("100 g of seasoning per 1 kg of galbi"));
    assert.ok(rec.verification!.vi.ok && rec.verification!.zh.ok, JSON.stringify(rec.verification?.vi.issues));
    assert.ok(rec.translations!.vi.steps[0].title.includes("sườn"), rec.translations!.vi.steps[0].title);
    assert.ok(rec.translations!.zh.steps[0].title.includes("排骨"), rec.translations!.zh.steps[0].title);
    assert.ok((rec.translations!.vi.steps[1].note_text ?? "").includes("sườn"), rec.translations!.vi.steps[1].note_text ?? "");
    assert.ok((rec.translations!.zh.steps[1].note_text ?? "").includes("烤排骨"), rec.translations!.zh.steps[1].note_text ?? "");
    rec = ackSafety(rec);
    assert.equal(rec.gate.can_send, true, rec.gate.reasons.map((r2) => r2.text).join(" "));
  });

  await test("EN Scenario C: shrimp allergy warning + shrimp fried rice → safety conflict blocks sending; kitchen floor wipe is not flagged", async () => {
    const rec = await createTaskRecord({ sourceText: s3en, unitDict: [], parseOptions: scenarioParseOptions(s3, "en") });
    assert.equal(rec.structured.tasks.length, 2, JSON.stringify(rec.structured.tasks.map((t) => t.title_ko)));
    assert.equal(rec.structured.tasks[0].item, "shrimp fried rice");
    assert.equal(rec.structured.tasks[0].action_code, "prepare");
    assert.equal(rec.structured.tasks[0].quantity?.value, 10);
    assert.equal(rec.structured.tasks[1].item, "kitchen floor");
    assert.equal(rec.structured.tasks[1].action_code, "wipe");
    assert.equal(rec.structured.safety_conflicts.length, 1);
    assert.equal(rec.structured.safety_conflicts[0].allergen, "shrimp");
    assert.ok(rec.structured.safety_conflicts[0].message.startsWith("The allergy warning (shrimp) and a task using the same ingredient"));
    assert.equal(rec.status, "blocked");
    assert.ok(rec.gate.reasons.some((x) => x.code === "safety_conflict"));
    assert.equal(rec.translations, null);
    assert.throws(() => sendTask(rec), (err: unknown) => err instanceof PipelineError && err.code === "blocked");
    assert.equal(ackSafety(rec).gate.can_send, false);
    assert.deepEqual(hangulStrings(rec.structured), []);
  });

  await test("EN completed sample: '5 p.m.' protected from the sentence splitter → 17:00, fridge shelf 3, single task, ready to send", async () => {
    const rec = await createTaskRecord({
      sourceText: COMPLETED_SAMPLE.source_en,
      unitDict: [],
      scenarioKey: COMPLETED_SAMPLE.key,
      seeded: true,
      parseOptions: COMPLETED_SAMPLE.parseOptions,
    });
    assert.equal(rec.structured.tasks.length, 1, JSON.stringify(rec.structured.tasks.map((t) => t.title_ko)));
    const t = rec.structured.tasks[0];
    assert.equal(t.item, "kimchi stew");
    assert.equal(t.quantity?.value, 10);
    assert.equal(t.quantity?.unit, "serving");
    assert.equal(t.deadline?.time, "17:00");
    assert.equal(t.location, "fridge shelf 3");
    assert.equal(rec.structured.ambiguities.length, 0);
    assert.equal(rec.status, "ready");
    assert.ok(rec.verification!.vi.ok && rec.verification!.zh.ok);
  });

  await test("EN typed edit demo: 'two boxes' → '4 kg' re-parse drops the box ambiguity (3 → 2), qty 4 kg; long input stays fast", async () => {
    const edited =
      "Slice 4 kg of onions and put them on fridge shelf 2, and boil one pot of kimchi stew. Finish before 6 o'clock. Today there is a customer with a peanut allergy, so never serve anything that contains peanuts.";
    const r = parseInstruction(edited, [], s2enOpts);
    assert.equal(r.tasks[0].quantity?.raw, "4 kg");
    assert.equal(r.tasks[0].quantity?.value, 4);
    assert.equal(r.tasks[0].quantity?.unit, "kg");
    assert.deepEqual(r.ambiguities.map((a) => a.kind).sort(), ["time", "unit"]);
    assert.equal(r.ambiguities.some((a) => a.term === "box"), false);
    // smart apostrophe (6 o’clock) is accepted
    const smart = parseInstruction(s2en.replace("6 o'clock", "6 o\u2019clock"), [], s2enOpts);
    assert.equal(smart.ambiguities.filter((a) => a.kind === "time").length, 1);
    // ReDoS guard: 10k-char adversarial input still parses quickly
    const big = "Make " + "a ".repeat(4000) + "one pot of kimchi stew and " + "and ".repeat(1500);
    const t0 = Date.now();
    parseInstruction(big, [], {});
    assert.ok(Date.now() - t0 < 1500, `long input took ${Date.now() - t0} ms`);
  });

  await test("EN guard demo: simulated draft blocked (6 of 11 fields), clean draft passes — English number words & clock normalized", async () => {
    const g = checkGrounding(HALLUCINATION_DEMO.en.source, HALLUCINATION_DEMO.en.candidate);
    assert.equal(g.ok, false);
    const bad = g.violations.map((v) => v.value);
    assert.ok(bad.includes("pork"), JSON.stringify(bad));
    assert.ok(bad.includes("2 kg") || bad.includes("2"), JSON.stringify(bad));
    assert.ok(bad.includes("20 minutes") || bad.includes("20:00"), JSON.stringify(bad));
    assert.ok(bad.includes("fridge shelf 2"), JSON.stringify(bad));
    const diff = groundingFields(HALLUCINATION_DEMO.en.source, HALLUCINATION_DEMO.en.candidate, g.violations);
    assert.equal(diff.length, 11, JSON.stringify(diff.map((f) => f.value)));
    assert.equal(diff.filter((f) => !f.grounded).length, 6, JSON.stringify(diff.map((f) => `${f.grounded ? "+" : "-"}${f.value}`)));
    const ok = checkGrounding(HALLUCINATION_DEMO.en.source, HALLUCINATION_DEMO.en.clean_candidate);
    assert.equal(ok.ok, true, JSON.stringify(ok.violations));
    // one → 1, and 6 o'clock accepts both 06:00 and 18:00 readings
    assert.equal(ok.candidate!.tasks[0].quantity?.value, 1);
  });

  await test("EN worker question → English for the chef; English chef answer → vi/zh on the worker screen (audit logs en)", async () => {
    let rec = await createTaskRecord({ sourceText: s2en, unitDict: [], parseOptions: s2enOpts, scenarioKey: "onion-kimchi", seeded: true });
    rec = (await clarifyAll(rec, scenarioPresets(s2, "en"))).record;
    rec = ackSafety(rec);
    rec = sendTask(rec);
    rec = await askQuestion(rec, "vi", "Hành tây cắt dày bao nhiêu?", "Nguyễn Văn A (demo)", "vi-A");
    assert.equal(rec.questions[0].text_ko, "How thick should the onions be sliced?");
    rec = await answerQuestion(rec, rec.questions[0].id, "Slice the onions about 5 mm thick");
    assert.equal(rec.questions[0].answer_translated, "Cắt hành tây dày khoảng 5 mm nhé.");
    assert.ok(rec.audit.some((a) => a.event === "question.asked" && a.detail === "vi → en"), JSON.stringify(rec.audit.slice(-4)));
    assert.ok(rec.audit.some((a) => a.event === "question.answered" && a.detail === "en → vi"));
    assert.deepEqual(hangulStrings(rec.questions), []);
    assert.deepEqual(hangulStrings(rec.audit), []);
  });

  await test("EN seed (default) has zero Hangul in the public state; KO seed keeps Korean originals", async () => {
    const en = await buildSeedState(1);
    const enPub = publicState(en);
    assert.deepEqual(hangulStrings(enPub), []);
    const byKey = Object.fromEntries(en.tasks.map((t) => [t.scenario_key, t]));
    assert.equal(byKey["galbi-thaw"].status, "needs_clarification");
    assert.equal(byKey["onion-kimchi"].status, "needs_clarification");
    assert.equal(byKey["allergy-conflict"].status, "blocked");
    assert.equal(byKey[COMPLETED_SAMPLE.key].status, "completed");
    assert.equal(byKey["galbi-thaw"].source_text, s1en);
    const ko = await buildSeedState(1, "ko");
    assert.ok(hangulStrings(publicState(ko)).length > 50, "KO seed keeps Korean originals");
    assert.equal(ko.tasks[0].source_text, s1.source);
    assert.equal(ko.tasks[1].status, "needs_clarification");
    assert.equal(ko.tasks[2].status, "blocked");
    assert.equal(ko.tasks[3].status, "completed");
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
