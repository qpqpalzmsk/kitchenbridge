import type { ParseOptions } from "./parser";
import type { WorkerLang } from "./schema";

// ---------------------------------------------------------------------------
// Demo Kitchen — 3 scenarios (synthetic, fictitious store) + 1 completed sample
// All names and cases are imaginary demo data (no real store, no real person).
//
// Every scenario ships in BOTH source languages:
//   * `source`     — the Korean instruction (한국어 UI / KO demo reset)
//   * `source_en`  — the English instruction (EN default UI / EN demo reset)
// The deterministic parser handles either language (see parser.ts/parser-en.ts).
// ---------------------------------------------------------------------------

export interface ScenarioEn {
  badge: string;
  title: string;
  subtitle: string;
  expectation: string;
  /** English source instruction (what the chef typed in EN mode). */
  source_en: string;
  /** Plain-English one-liner, kept for the KO UI's "meaning in English" hint. */
  source_summary: string;
}

export interface DemoScenario {
  key: string;
  badge: string;
  title: string;
  subtitle: string;
  expectation: string;
  /** Korean source instruction (KO UI / KO demo reset). */
  source: string;
  /** English UI copy + the English source instruction (EN default). */
  en: ScenarioEn;
  accent: "green" | "amber" | "red" | "blue";
  parseOptions?: ParseOptions;
  parseOptions_en?: ParseOptions;
  /** quick-fill answers for the clarification questions (match by term substring) — Korean source */
  presets: { match: string; answer: string }[];
  /** quick-fill answers — English source */
  presets_en: { match: string; answer: string }[];
  quick_questions: Record<WorkerLang, string[]>;
  quick_answers: string[];
  quick_answers_en: string[];
}

export const GALBI_SOURCE_EN =
  "Take 5 kg of galbi out of the freezer and thaw it in cold water. Add the seasoning ingredients as needed and marinate for 30 minutes. Then portion it into 1-serving packs and put them on fridge shelf 1. Watch the flame and wash your hands.";

export const ONION_SOURCE_EN =
  "Slice two boxes of onions and put them on fridge shelf 2, and boil one pot of kimchi stew. Finish before 6 o'clock. Today there is a customer with a peanut allergy, so never serve anything that contains peanuts.";

export const SHRIMP_SOURCE_EN =
  "Today there is a customer with a shrimp allergy, so never serve anything that contains shrimp. For lunch, make shrimp fried rice for 10 servings and wipe the kitchen floor.";

export const COMPLETED_SOURCE_EN =
  "Boil kimchi stew for 10 servings and put it on fridge shelf 3. Finish before 5 p.m.";

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    key: "galbi-thaw",
    badge: "시나리오 A",
    title: "갈비 해동 · 양념 · 소분",
    subtitle: "‘적당히’ 같은 모호 표현 → 매장 기준 확인이 필요합니다. 화기·위생 안전 항목 포함.",
    expectation: "확인 필요(발송 차단) → 기준 입력 → 안전 확인 → 발송",
    source:
      "갈비 5kg 냉동고에서 꺼내서 찬물에 해동하고, 양념 재료는 적당히 넣어서 30분 재워. 그다음 1인분씩 소분해서 냉장고 1층에 넣어 둬. 화기 조심하고 손 씻고.",
    en: {
      badge: "Scenario A",
      title: "Galbi: thaw · marinate · portion",
      subtitle:
        "A vague amount (“as needed”) → the store's own standard must be confirmed. Includes fire and hygiene safety items.",
      expectation: "Needs clarification (send blocked) → enter standard → safety review → send",
      source_en: GALBI_SOURCE_EN,
      source_summary:
        "Take 5 kg of galbi out of the freezer, thaw in cold water, add seasoning “as needed” and marinate 30 minutes. Portion into 1-serving packs and store on fridge shelf 1. Watch the flame and wash your hands.",
    },
    accent: "amber",
    parseOptions: {
      vagueSuggestions: ["갈비 1kg당 양념 100g", "1kg당 간장 50ml · 설탕 20g · 마늘 10g"],
    },
    parseOptions_en: {
      vagueSuggestions: [
        "100 g of seasoning per 1 kg of galbi",
        "Per 1 kg: soy sauce 50 ml · sugar 20 g · garlic 10 g",
      ],
    },
    presets: [{ match: "적당히", answer: "갈비 1kg당 양념 100g" }],
    presets_en: [{ match: "as needed", answer: "100 g of seasoning per 1 kg of galbi" }],
    quick_questions: {
      vi: ["Bao giờ thì xong?", "Tôi có thể rửa tay ở đâu?"],
      zh: ["几点前要完成？", "洗手在哪里？"],
    },
    quick_answers: ["양파는 5mm 정도로 썰어 주세요", "18시 전까지 끝내 주세요", "손은 싱크대 옆 세면대에서 씻어 주세요"],
    quick_answers_en: [
      "Slice the onions about 5 mm thick",
      "Finish before 18:00",
      "Wash your hands at the basin next to the sink",
    ],
  },
  {
    key: "onion-kimchi",
    badge: "시나리오 B",
    title: "양파 2박스 · 김치찌개 1솥 · 땅콩 알레르기",
    subtitle: "‘박스·솥·6시’ 모호성 3개 + 안전 배지. 15초 오답 감지 데모의 주 시나리오입니다.",
    expectation: "단위 확인(1박스=10kg, 1솥=30인분, 18:00) → 발송 → 되읽기 오답 감지 → 이해 확인됨 ✅",
    source:
      "양파 두 박스 썰어서 냉장고 2층에 넣고, 김치찌개 한 솥 끓여 놓아라. 6시 전에 끝내고. 오늘 땅콩 알레르기 손님 있으니까 땅콩 들어간 거 절대 내보내면 안 돼.",
    en: {
      badge: "Scenario B",
      title: "Onions 2 boxes · Kimchi stew 1 pot · Peanut allergy",
      subtitle:
        "3 ambiguities (‘box · pot · 6 o'clock’) + a safety badge. The main scenario of the 15-second wrong-answer demo.",
      expectation:
        "Confirm units (1 box = 10 kg, 1 pot = 30 servings, 18:00) → send → read-back wrong answer caught → understanding confirmed ✅",
      source_en: ONION_SOURCE_EN,
      source_summary:
        "Slice 2 boxes of onions and put them on fridge shelf 2, boil 1 pot of kimchi stew. Finish before 6 o'clock. Today there is a customer with a peanut allergy — never serve anything containing peanuts.",
    },
    accent: "green",
    parseOptions: {
      unitSuggestions: { 박스: ["10kg", "20kg", "5kg"], 솥: ["30인분", "20인분", "10인분"] },
    },
    parseOptions_en: {
      unitSuggestions: { box: ["10 kg", "20 kg", "5 kg"], pot: ["30 servings", "20 servings", "10 servings"] },
    },
    presets: [
      { match: "박스", answer: "10kg" },
      { match: "솥", answer: "30인분" },
      { match: "6시 전", answer: "오늘 18:00 전" },
    ],
    presets_en: [
      { match: "box", answer: "10 kg" },
      { match: "pot", answer: "30 servings" },
      { match: "o'clock", answer: "today before 18:00" },
    ],
    quick_questions: {
      vi: ["Hành tây cắt dày bao nhiêu?", "Bao giờ thì xong?", "Có được cho thêm đường không?"],
      zh: ["洋葱要切多厚？", "几点前要完成？", "可以加糖吗？"],
    },
    quick_answers: [
      "양파는 5mm 정도로 썰어 주세요",
      "18시 전까지 끝내 주세요",
      "설탕은 넣지 마세요",
      "네, 그렇게 해 주세요",
    ],
    quick_answers_en: [
      "Slice the onions about 5 mm thick",
      "Finish before 18:00",
      "Do not add sugar",
      "Yes, please do that",
    ],
  },
  {
    key: "allergy-conflict",
    badge: "시나리오 C",
    title: "새우 알레르기 경고 + 새우 볶음밥 (안전 검증 실패)",
    subtitle:
      "알레르기 경고와 같은 재료(새우)를 쓰는 작업이 원문에 함께 있습니다 → fail-closed 발송 차단.",
    expectation: "검증 실패 → 발송 차단 (원문을 고치기 전까지 절대 발송 불가)",
    source:
      "오늘 새우 알레르기 손님 있으니까 새우 들어간 거 절대 내보내면 안 돼. 점심에 새우 볶음밥 10인분 만들어 놓고, 주방 바닥 좀 닦아 놔.",
    en: {
      badge: "Scenario C",
      title: "Shrimp allergy warning + shrimp fried rice (safety verification fails)",
      subtitle:
        "The source contains both an allergy warning and a task using the same ingredient (shrimp) → send blocked (fail-closed).",
      expectation: "Verification failed → send blocked (can never be sent until the source is fixed)",
      source_en: SHRIMP_SOURCE_EN,
      source_summary:
        "Today there is a customer with a shrimp allergy — never serve anything containing shrimp. For lunch, make shrimp fried rice for 10 servings and wipe the kitchen floor.",
    },
    accent: "red",
    presets: [],
    presets_en: [],
    quick_questions: {
      vi: ["Tôi có thể rửa tay ở đâu?"],
      zh: ["洗手在哪里？"],
    },
    quick_answers: ["네, 그렇게 해 주세요"],
    quick_answers_en: ["Yes, please do that"],
  },
];

export interface CompletedSample {
  key: string;
  title: string;
  source: string;
  source_en: string;
  enTitle: string;
  enSummary: string;
  parseOptions?: ParseOptions;
}

export const COMPLETED_SAMPLE: CompletedSample = {
  key: "completed-sample",
  title: "완료된 카드 예시 — 김치찌개 10인분 (어제 마감)",
  source: "김치찌개 10인분 끓여서 냉장고 3층에 넣어 둬. 오후 5시 전까지.",
  source_en: COMPLETED_SOURCE_EN,
  enTitle: "Completed card sample — kimchi stew for 10 (closed yesterday)",
  enSummary: "Boil kimchi stew for 10 servings and put it on fridge shelf 3. Finish before 5 p.m.",
};

export const HALLUCINATION_DEMO = {
  key: "hallucination-guard",
  title: "AI 환각 가드 — 원문에 없는 재료·수량 차단",
  source: "김치찌개 한 솥 끓여 놓아라. 6시 전에 끝내고.",
  explanation:
    "모의 AI 초안이 원문에 없는 ‘돼지고기 2kg’과 ‘20분/20:00’을 만들어 넣으려 합니다. 결정적 가드가 원문과 대조해 즉시 차단(fail-closed)합니다.",
  candidate: {
    tasks: [
      {
        title_ko: "김치찌개 한 솥 끓이기",
        item: "김치찌개",
        action_ko: "끓이기",
        quantity: { raw: "한 솥", value: 1, unit: "솥" },
        deadline: { raw: "6시 전", time: null },
        location: null,
      },
      {
        title_ko: "돼지고기 2kg 추가",
        item: "돼지고기",
        action_ko: "넣기",
        quantity: { raw: "2kg", value: 2, unit: "kg" },
        deadline: null,
        location: null,
      },
      {
        title_ko: "김치찌개 20분 더 끓이기",
        item: "김치찌개",
        action_ko: "끓이기",
        quantity: null,
        deadline: { raw: "20분", time: "20:00" },
        location: "냉장고 2층",
      },
    ],
  },
  clean_candidate: {
    tasks: [
      {
        title_ko: "김치찌개 한 솥 끓이기",
        item: "김치찌개",
        action_ko: "끓이기",
        quantity: { raw: "한 솥", value: 1, unit: "솥" },
        deadline: { raw: "6시 전", time: null },
        location: null,
      },
    ],
  },
  en: {
    title: "AI hallucination guard — blocks ingredients and quantities not in the source",
    explanation:
      "A simulated incorrect AI draft tries to add ‘2 kg of pork’ and ‘20 minutes / 20:00’, neither of which is in the source. The deterministic guard compares the draft with the source and blocks it immediately (fail-closed).",
    source: "Make one pot of kimchi stew. Finish before 6 o'clock.",
    source_summary: "Make one pot of kimchi stew. Finish before 6 o'clock.",
    candidate: {
      tasks: [
        {
          title_ko: "Boil one pot of kimchi stew",
          item: "kimchi stew",
          action_ko: "boil",
          quantity: { raw: "one pot", value: 1, unit: "pot" },
          deadline: { raw: "6 o'clock", time: null },
          location: null,
        },
        {
          title_ko: "Add 2 kg of pork",
          item: "pork",
          action_ko: "add",
          quantity: { raw: "2 kg", value: 2, unit: "kg" },
          deadline: null,
          location: null,
        },
        {
          title_ko: "Boil kimchi stew 20 more minutes",
          item: "kimchi stew",
          action_ko: "boil",
          quantity: null,
          deadline: { raw: "20 minutes", time: "20:00" },
          location: "fridge shelf 2",
        },
      ],
    },
    clean_candidate: {
      tasks: [
        {
          title_ko: "Boil one pot of kimchi stew",
          item: "kimchi stew",
          action_ko: "boil",
          quantity: { raw: "one pot", value: 1, unit: "pot" },
          deadline: { raw: "6 o'clock", time: null },
          location: null,
        },
      ],
    },
  },
};

export const HALLUCINATION_DEMO_SOURCE = HALLUCINATION_DEMO.source;
export const HALLUCINATION_DEMO_CANDIDATE = HALLUCINATION_DEMO.candidate;

export const DEMO_STORE_NAME = "Demo Kitchen (fictional store)";
export const DEMO_STORE_ID = "demo-kitchen";

export function getScenario(key: string): DemoScenario | undefined {
  return DEMO_SCENARIOS.find((s) => s.key === key);
}

export type SourceLang = "ko" | "en";

/** Pick the scenario source text in the requested language (default: EN). */
export function scenarioSource(sc: DemoScenario, lang: SourceLang): string {
  return lang === "ko" ? sc.source : sc.en.source_en;
}

export function scenarioParseOptions(sc: DemoScenario, lang: SourceLang): ParseOptions {
  return (lang === "ko" ? sc.parseOptions : sc.parseOptions_en) ?? {};
}

export function scenarioPresets(sc: DemoScenario, lang: SourceLang): { match: string; answer: string }[] {
  return (lang === "ko" ? sc.presets : sc.presets_en) ?? [];
}

export function scenarioQuickAnswers(sc: DemoScenario, lang: SourceLang): string[] {
  return (lang === "ko" ? sc.quick_answers : sc.quick_answers_en) ?? [];
}
