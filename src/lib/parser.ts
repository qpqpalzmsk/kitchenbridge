import {
  AmbiguitySchema,
  DeadlineSchema,
  QuantitySchema,
  SafetyItemSchema,
  StructuredInstructionSchema,
  TaskItemSchema,
  type Ambiguity,
  type Deadline,
  type Quantity,
  type SafetyConflict,
  type SafetyItem,
  type StructuredInstruction,
  type TaskItem,
  type UnitDictEntry,
} from "./schema";
import { ITEM_LEX } from "./lexicon";

const LEX_KEYS = new Set(Object.keys(ITEM_LEX));

// ---------------------------------------------------------------------------
// KitchenBridge — deterministic Korean instruction parser
//
// Principle: the source text is the only source of truth.
//  * numbers, units, times and locations are extracted from the source with code
//  * ambiguous units / am-pm-less times / vague words become clarification
//    questions (shipping is blocked until the manager answers: fail-closed)
//  * safety / allergy items are detected by rules (not by an LLM)
// ---------------------------------------------------------------------------

export const STORE_DEPENDENT_UNITS = [
  "박스",
  "봉지",
  "솥",
  "바가지",
  "꼬집",
  "줌",
  "스푼",
  "컵",
  "포",
  "판",
  "모",
  "케이스",
  "통",
  "망",
  "접시",
] as const;

export const UNIT_BASE: Record<string, string> = {
  박스: "kg",
  봉지: "g",
  솥: "인분",
  바가지: "g",
  꼬집: "g",
  줌: "g",
  스푼: "ml",
  컵: "ml",
  포: "개",
  판: "개",
  모: "개",
  케이스: "개",
  통: "개",
  망: "개",
  접시: "인분",
};

export const NUM_KO: Record<string, number> = {
  한: 1,
  두: 2,
  세: 3,
  네: 4,
  다섯: 5,
  여섯: 6,
  일곱: 7,
  여덟: 8,
  아홉: 9,
  열: 10,
};

const NUM_TOKENS = "\\d{1,2}(?:\\.\\d+)?|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열";

const UNIT_TOKENS =
  "kg|kg|g|ml|mL|L|리터|박스|봉지|솥|인분|개|모|줄|판|바가지|꼬집|줌|스푼|컵|포|망|통|케이스|덩이|쪽|대|마리|근";

export const ALLERGEN_WORDS = [
  "땅콩",
  "새우",
  "게",
  "우유",
  "유제품",
  "계란",
  "달걀",
  "밀",
  "호두",
  "견과류",
  "생선",
  "조개",
  "복숭아",
  "토마토",
  "메밀",
  "참깨",
  "대두",
  "콩",
  "아황산",
];

const VAGUE_REGEX = /(적당히|적당량|조금|약간|넉넉하게|넉넉히|알맞게|대충|알아서|기호에\s*맞게)/g;

const PREP_ACTIONS = new Set([
  "boil",
  "slice",
  "chop",
  "marinate",
  "thaw",
  "portion",
  "stirfry",
  "fry",
  "blanch",
  "prepare",
  "cook",
]);

type ActionDef = { code: string; ko: string; priority: number; re: RegExp };

const ACTIONS: ActionDef[] = [
  { code: "slice", ko: "썰기", priority: 10, re: /(썰어|썰고|썰기|썰어서|채\s*썰|슬라이스)/g },
  { code: "chop", ko: "다지기", priority: 11, re: /(다져|다지고|다지기)/g },
  { code: "boil", ko: "끓이기", priority: 12, re: /(끓여|끓이고|끓이기|끓이|끓여\s*놔|끓여\s*둬)/g },
  { code: "marinate", ko: "염지·재우기", priority: 13, re: /(재워|재우고|재우기|염지|버무려|버무리고)/g },
  { code: "thaw", ko: "해동하기", priority: 14, re: /(해동|녹여|녹이고)/g },
  { code: "portion", ko: "소분하기", priority: 15, re: /(소분|나눠\s*담|나눠\s*넣|포장해|포장하고)/g },
  { code: "stirfry", ko: "볶기", priority: 16, re: /(볶아|볶고|볶기)/g },
  { code: "fry", ko: "튀기기", priority: 17, re: /(튀겨|튀기고|튀기기)/g },
  { code: "blanch", ko: "데치기", priority: 18, re: /(데쳐|데치고|데치기)/g },
  { code: "prepare", ko: "준비하기", priority: 19, re: /(준비해|준비하고|준비|만들어\s*놔|만들어\s*둬|만들고|만들어|세팅해|셋팅해|차려)/g },
  { code: "cook", ko: "조리하기", priority: 20, re: /(조리해|조리하고|조리|익혀|익히고)/g },
  { code: "heat", ko: "데우기", priority: 21, re: /(데워|데우고|데우기|가열해)/g },
  { code: "wash", ko: "씻기", priority: 22, re: /(씻어|씻고|씻기|헹궈|헹구고)/g },
  { code: "wipe", ko: "닦기", priority: 23, re: /(닦아|닦고|닦기|청소해|청소하고|쓸어)/g },
  { code: "take_out", ko: "꺼내기", priority: 30, re: /(꺼내|빼서|빼고)/g },
  { code: "put_in", ko: "넣기", priority: 31, re: /(넣어|넣고|넣기|담아|담고)/g },
  { code: "turn_on", ko: "켜기", priority: 32, re: /(켜고|켜\s*놔|켜\s*둬|켜둬|켜\s*둘)/g },
  { code: "turn_off", ko: "끄기", priority: 32, re: /(끄고|꺼\s*놔|꺼\s*둬|꺼둬|꺼\s*둘)/g },
];

export interface ParseOptions {
  /** suggestions shown to the manager for vague words */
  vagueSuggestions?: string[];
  /** suggestions per unit term, e.g. { "박스": ["10kg", "20kg"] } */
  unitSuggestions?: Record<string, string[]>;
}

// ------------------------------ helpers -----------------------------------

function normalizeUnit(unit: string): string {
  if (unit === "mL") return "ml";
  return unit;
}

function stripSpaces(s: string): string {
  return s.replace(/\s+/g, "");
}

function sentenceAround(text: string, index: number): string {
  let start = index;
  while (start > 0 && !".\n!?".includes(text[start - 1])) start--;
  let end = index;
  while (end < text.length && !".\n!?".includes(text[end])) end++;
  return text.slice(start, end).trim();
}

interface Clause {
  text: string;
  start: number;
}

function splitClauses(text: string): Clause[] {
  const clauses: Clause[] = [];
  let start = 0;
  const push = (s: number, e: number) => {
    const raw = text.slice(s, e);
    const trimmed = raw.trim();
    if (trimmed) {
      const offset = raw.indexOf(trimmed);
      clauses.push({ text: trimmed, start: s + offset });
    }
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    let boundary = ch === "," || ch === "\n" || ch === "!" || ch === "?";
    if (ch === ".") {
      const prev = text[i - 1] ?? "";
      const next = text[i + 1] ?? "";
      boundary = !(/\d/.test(prev) && /\d/.test(next));
    }
    if (boundary) {
      push(start, i);
      start = i + 1;
    }
  }
  push(start, text.length);
  return clauses;
}

function parseNumToken(tok: string): number | null {
  if (/^\d/.test(tok)) {
    const n = Number(tok);
    return Number.isFinite(n) ? n : null;
  }
  return NUM_KO[tok] ?? null;
}

export function extractNumbers(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/\d+(?:\.\d+)?/g)) out.add(m[0]);
  for (const [k, v] of Object.entries(NUM_KO)) {
    const re = new RegExp(
      `(?:^|[\\s(,])${k}\\s*(?:개|박스|봉지|솥|인분|모|줄|판|시|명|분|시간|잔|컵|스푼|꼬집|줌|바가지|케이스|통|포|대|쪽|덩이|마리|근)`,
    );
    if (re.test(text)) out.add(String(v));
  }
  return [...out];
}

// ------------------------------ quantities --------------------------------

interface RawQtyMatch {
  raw: string;
  value: number;
  unit: string;
  index: number;
}

function findQuantities(text: string): RawQtyMatch[] {
  const re = new RegExp(`(${NUM_TOKENS})\\s*(${UNIT_TOKENS})(?:\\s*씩)?`, "g");
  const out: RawQtyMatch[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const value = parseNumToken(m[1]);
    if (value === null) continue;
    // Skip "6시" style time tokens and "30분" durations (handled separately)
    const unit = normalizeUnit(m[2]);
    if (unit === "시") continue;
    out.push({ raw: m[0].trim(), value, unit, index: m.index });
  }
  return out;
}

// ------------------------------ deadlines ----------------------------------

interface RawDeadlineMatch {
  raw: string;
  hour: number;
  minute: number;
  ampm: string | null;
  needsAmPm: boolean;
  time: string | null;
  index: number;
}

function findDeadlines(text: string): RawDeadlineMatch[] {
  const re = new RegExp(`(오전|오후|아침|점심|저녁|밤|새벽)?\\s*(${NUM_TOKENS})\\s*시(?!간)\\s*(반)?\\s*(전|까지|쯤|에)?`, "g");
  const out: RawDeadlineMatch[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const hour = parseNumToken(m[2]);
    if (hour === null || hour < 1 || hour > 24) continue;
    const ampm = m[1] ?? null;
    const minute = m[3] === "반" ? 30 : 0;
    const needsAmPm = !ampm && hour <= 12;
    let time: string | null = null;
    if (!needsAmPm) {
      let h = hour;
      if (ampm) {
        if (["오전", "아침", "새벽"].includes(ampm)) h = hour === 12 ? 0 : hour;
        else h = hour < 12 ? hour + 12 : hour;
      }
      time = `${String(h).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    }
    out.push({ raw: m[0].trim(), hour, minute, ampm, needsAmPm, time, index: m.index });
  }
  return out;
}

function findDurations(text: string): { raw: string; index: number }[] {
  const re = new RegExp(`(${NUM_TOKENS})\\s*(분|시간)(?:\\s*(?:동안|간))?`, "g");
  const out: { raw: string; index: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    // "6시 30분" is part of a deadline, not a duration
    const before = text.slice(Math.max(0, m.index - 8), m.index);
    if (/시\s*$/.test(before)) continue;
    out.push({ raw: m[0].trim(), index: m.index });
  }
  return out;
}

// ------------------------------ locations ----------------------------------

const STORAGE_WORDS = ["보온밥솥", "냉장고", "냉동고", "싱크대", "조리대", "선반", "창고", "워머", "오븐", "튀김기"];

function findLocation(text: string): string | null {
  for (const w of STORAGE_WORDS) {
    const m = text.match(new RegExp(`${w}\\s*(?:(\\d+)\\s*(층|번|칸))?`));
    if (m) return m[2] ? `${w} ${m[1]}${m[2]}` : w;
  }
  const m2 = text.match(/(\d+)\s*(층)\s*(?:에|으로|로)?/);
  if (m2) return `${m2[1]}층`;
  return null;
}

// ------------------------------ safety -------------------------------------

export function detectSafety(source: string, offset = 0): SafetyItem[] {
  const items: SafetyItem[] = [];
  const seen = new Set<string>();
  const add = (
    kind: SafetyItem["kind"],
    original: string,
    text_ko: string,
    allergen: string | null = null,
  ) => {
    const key = `${kind}|${original}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({
      id: `safe-${items.length + 1}`,
      kind,
      allergen,
      text_ko,
      detail_ko: original,
      original,
      mandatory_readback: true,
    });
  };

  // Allergy — find allergen next to "알레르기/알러지"
  for (const allergen of ALLERGEN_WORDS) {
    // lookbehind prevents "콩" from matching inside "땅콩"
    const re = new RegExp(`(?<![가-힣])${allergen}\\s*(?:알레르기|알러지)`);
    const m = re.exec(source);
    if (m) {
      const detail = sentenceAround(source, m.index);
      add(
        "allergy",
        m[0],
        `${allergen} 알레르기 — ${allergen} 함유 재료·메뉴 절대 금지`,
        allergen,
      );
      void detail;
    }
  }
  if (/알레르기|알러지/.test(source) && !items.some((i) => i.kind === "allergy")) {
    const idx = source.search(/알레르기|알러지/);
    add("allergy", sentenceAround(source, idx), "알레르기 주의 — 원문 확인 필요", null);
  }

  const rules: { kind: SafetyItem["kind"]; re: RegExp; text: string }[] = [
    { kind: "fire", re: /화기|가스|불\s*조심|인화|화구|버너/, text: "화기·가스 주의 — 불 조심, 사용 후 끄기" },
    { kind: "knife", re: /칼\s*(?:조심|주의|날)|베임|베지\s*않게|날카로/, text: "칼 주의 — 베이지 않게 조심" },
    { kind: "hot", re: /끓는\s*기름|뜨거운\s*(?:솥|물|기름|팬)|화상|증기|뜨거우니/, text: "뜨거움 주의 — 화상 조심" },
    { kind: "hygiene", re: /손\s*씻|위생|장갑|소독|교차\s*오염/, text: "위생 — 손 씻기·장갑 착용" },
  ];
  for (const r of rules) {
    const m = r.re.exec(source);
    if (m) add(r.kind, sentenceAround(source, m.index), r.text);
  }
  void offset;
  return items;
}

// ------------------------------ tasks --------------------------------------

function cleanItemText(raw: string): string | null {
  let t = raw.trim();
  t = t.replace(
    /^(?:그다음|그리고|먼저|오늘|지금|이따가|나중에|매장|점심에|점심|저녁에|저녁|아침에|아침|다\s*음에)\s*/g,
    "",
  );
  t = t.replace(/^(?:은|는|이|가|을|를)\s*/g, "");
  const stop = new Set(["좀", "잘", "다", "더", "모두", "전부", "각각", "다시", "곧", "빨리", "천천히", "조금", "매우", "아주"]);
  const stripParticle = (tok: string): string => {
    if (LEX_KEYS.has(tok)) return tok; // 뼈구이, 오이 ... are words, not particles
    if (tok.length <= 2) return tok;
    if (tok.endsWith("구이")) return tok;
    return tok.replace(/(?:은|는|이|가|을|를|에서|으로|로|에|의)$/, "");
  };
  const tokens = t
    .split(/\s+/)
    .filter(Boolean)
    .filter((tok) => !stop.has(tok))
    .map(stripParticle)
    .filter(Boolean)
    .slice(0, 4);
  if (!tokens.length) return null;
  const out = tokens.join(" ");
  if (/^(?:그것|이것|저것|거|것|때|후|전|동안|오늘|지금)$/.test(out)) return null;
  return out;
}

/** Remove safety-only fragments so "화기 조심하고 손 씻고" is not turned into a task. */
export function stripSafetyFragments(clause: string): string {
  return clause
    .replace(/(?:화기|가스|불)\s*(?:조심|주의)(?:하고|해|해요|해서|하세요|할\s*것)?/g, " ")
    .replace(/손\s*(?:을\s*)?씻(?:고|어|어요|어라|어서|기)?/g, " ")
    .replace(/절대[^.!?]*?(?:안\s*돼(?:요)?|안\s*된다(?:고)?|안\s*됩니다|금지(?:야|입니다)?)/g, " ")
    .replace(/알레르기\s*(?:손님|고객|있는|있으니까|있어서|있고|있다|있음|있어)?/g, " ")
    .trim();
}

// ------------------------------ main parse ---------------------------------

export function parseInstruction(
  sourceText: string,
  unitDict: UnitDictEntry[] = [],
  opts: ParseOptions = {},
): StructuredInstruction {
  const source = sourceText.replace(/\r\n/g, "\n").trim();
  const safety = detectSafety(source);
  const clauses = splitClauses(source);

  const tasks: TaskItem[] = [];
  const ambiguities: Ambiguity[] = [];
  const globalDeadlines: RawDeadlineMatch[] = [];
  let ambCounter = 0;
  const nextAmbId = () => `amb-${++ambCounter}`;

  let taskCounter = 0;

  for (const clause of clauses) {
    const taskText = stripSafetyFragments(clause.text);
    if (!taskText) continue;

    // all action matches in this clause (on the original clause text)
    const actionMatches: { code: string; ko: string; priority: number; index: number; text: string }[] = [];
    for (const a of ACTIONS) {
      a.re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = a.re.exec(clause.text)) !== null) {
        actionMatches.push({ code: a.code, ko: a.ko, priority: a.priority, index: m.index, text: m[0] });
      }
    }

    const deadlines = findDeadlines(clause.text);
    const quantities = findQuantities(taskText);
    const vagueMatches: { term: string; index: number }[] = [];
    for (const m of clause.text.matchAll(VAGUE_REGEX)) {
      vagueMatches.push({ term: m[0], index: m.index ?? 0 });
    }
    const durations = findDurations(clause.text);

    // A clause with no kitchen action is not a task (it may carry a global deadline).
    const realActions = actionMatches.filter((am) => {
      // "손 씻" was already stripped; keep remaining actions
      return true;
    });
    if (!realActions.length) {
      globalDeadlines.push(...deadlines);
      continue;
    }

    // Main action = highest priority (prep actions win over logistics like 넣기/꺼내기)
    realActions.sort((a, b) => a.priority - b.priority || a.index - b.index);
    const main = realActions[0];

    // Where does the item name end? at the first quantity / vague word / action
    const itemEnd = Math.min(
      ...[quantities[0]?.index ?? Infinity, vagueMatches[0]?.index ?? Infinity, main.index].filter((n) => n !== undefined),
    );
    const itemRaw = taskText.slice(0, Number.isFinite(itemEnd) ? itemEnd : taskText.length);
    const item = cleanItemText(itemRaw);

    const id = `task-${++taskCounter}`;

    // --- quantity ---
    let quantity: Quantity | null = null;
    let vagueForTask: string | null = null;
    if (quantities.length) {
      const q = quantities[0];
      quantity = {
        raw: q.raw,
        value: q.value,
        unit: q.unit,
        clarified: false,
        normalized: null,
        span: { start: clause.start + q.index, end: clause.start + q.index + q.raw.length },
      };
      if (STORE_DEPENDENT_UNITS.includes(q.unit as (typeof STORE_DEPENDENT_UNITS)[number])) {
        const entry = unitDict.find(
          (e) => e.term === q.unit && (e.applies_to === item || e.applies_to === "*"),
        );
        if (entry) {
          quantity.normalized = {
            value: Math.round(q.value * entry.per_unit * 1000) / 1000,
            unit: entry.base_unit,
            note: `1${entry.term} = ${entry.per_unit}${entry.base_unit}`,
          };
        } else {
          const base = UNIT_BASE[q.unit] ?? "개";
          const suggestions = opts.unitSuggestions?.[q.unit] ?? [`10${base}`, `5${base}`, `20${base}`].filter((s, i, arr) => arr.indexOf(s) === i);
          ambiguities.push({
            id: nextAmbId(),
            kind: "unit",
            task_id: id,
            term: q.unit,
            item,
            unit: q.unit,
            base_unit: base,
            question_ko: `${item ?? "이 품목"} 1${q.unit} = 몇 ${base}인가요? (매장마다 단위가 다릅니다)`,
            suggestions,
            resolved: false,
            answer: null,
            resolution_ko: null,
            resolved_at: null,
          });
        }
      } else {
        quantity.normalized = { value: q.value, unit: q.unit, note: "" };
      }
    }

    // --- vague word ---
    for (const v of vagueMatches) {
      if (vagueForTask) break;
      vagueForTask = v.term;
      const suggestions =
        opts.vagueSuggestions && opts.vagueSuggestions.length
          ? opts.vagueSuggestions
          : ["1kg당 100g", "1kg당 50g", "한 주먹(약 30g)"];
      ambiguities.push({
        id: nextAmbId(),
        kind: "vague",
        task_id: id,
        term: v.term,
        item,
        unit: null,
        base_unit: null,
        question_ko: `‘${v.term}’ — 매장 기준 수량을 알려 주세요. (예: 1kg당 몇 g 또는 몇 ml)`,
        suggestions,
        resolved: false,
        answer: null,
        resolution_ko: null,
        resolved_at: null,
      });
    }

    // --- missing quantity ---
    if (!quantity && !vagueForTask && PREP_ACTIONS.has(main.code)) {
      ambiguities.push({
        id: nextAmbId(),
        kind: "quantity",
        task_id: id,
        term: "수량 없음",
        item,
        unit: null,
        base_unit: null,
        question_ko: `‘${item ?? main.ko}’ 작업의 수량이 원문에 없습니다. 몇 개/몇 인분인가요?`,
        suggestions: [],
        resolved: false,
        answer: null,
        resolution_ko: null,
        resolved_at: null,
      });
    }

    // --- deadline ---
    let deadline: Deadline | null = null;
    if (deadlines.length) {
      const d = deadlines[0];
      deadline = {
        raw: d.raw,
        hour: d.hour,
        minute: d.minute,
        time: d.time,
        needs_am_pm: d.needsAmPm,
        span: { start: clause.start + d.index, end: clause.start + d.index + d.raw.length },
      };
    }

    // --- duration ---
    const duration = durations.length ? durations[0].raw : null;

    // --- location ---
    const location = findLocation(clause.text);

    // --- hazards mentioned in this clause ---
    const hazard_kinds = safety
      .filter((s) => clause.text.includes(s.original) || clause.text.includes(s.original.split(" ")[0]))
      .map((s) => s.kind);

    const titleParts = [item, quantity?.raw ?? null, main.ko].filter(Boolean);
    const title_ko = titleParts.join(" ");

    tasks.push({
      id,
      title_ko,
      item,
      action_ko: main.ko,
      action_code: main.code,
      quantity,
      deadline,
      duration_ko: duration,
      location,
      hazard_kinds,
      note_ko: null,
      source_clause: clause.text,
      span: { start: clause.start, end: clause.start + clause.text.length },
    });
  }

  // Apply global deadlines ("6시 전에 끝내고") to tasks without their own deadline
  if (globalDeadlines.length) {
    const g = globalDeadlines[0];
    for (const t of tasks) {
      if (!t.deadline) {
        t.deadline = {
          raw: g.raw,
          hour: g.hour,
          minute: g.minute,
          time: g.time,
          needs_am_pm: g.needsAmPm,
          span: { start: g.index, end: g.index + g.raw.length },
        };
      }
    }
  }

  // One time ambiguity per distinct ambiguous deadline raw value
  const seenDeadlineRaws = new Set<string>();
  for (const t of tasks) {
    const d = t.deadline;
    if (!d || !d.needs_am_pm || d.time) continue;
    if (seenDeadlineRaws.has(d.raw)) continue;
    seenDeadlineRaws.add(d.raw);
    const altSuffix = d.minute ? `:${String(d.minute).padStart(2, "0")}` : ":00";
    const pmHour = d.hour! < 12 ? d.hour! + 12 : d.hour!;
    const amLabel = `${String(d.hour === 12 ? 0 : d.hour).padStart(2, "0")}${altSuffix}`;
    const pmLabel = `${String(pmHour).padStart(2, "0")}${altSuffix}`;
    ambiguities.push({
      id: nextAmbId(),
      kind: "time",
      task_id: null,
      term: d.raw,
      item: null,
      unit: null,
      base_unit: null,
      question_ko: `‘${d.raw}’은 오늘 ${pmLabel} 전인가요, 오늘 ${amLabel} 전인가요?`,
      suggestions: [`오늘 ${pmLabel} 전`, `오늘 ${amLabel} 전`],
      resolved: false,
      answer: null,
      resolution_ko: null,
      resolved_at: null,
    });
  }

  return recomputeConflicts({
    source_text: source,
    tasks,
    safety,
    ambiguities,
    safety_conflicts: [],
    grounding: {
      numbers_in_source: extractNumbers(source),
      violations: [],
    },
    parser: "deterministic",
    parser_note: null,
  });
}

/** Recompute safety conflicts (allergy warning + task that uses the same ingredient). */
export function recomputeConflicts(structured: StructuredInstruction): StructuredInstruction {
  const conflicts: SafetyConflict[] = [];
  for (const s of structured.safety) {
    if (s.kind !== "allergy" || !s.allergen) continue;
    for (const t of structured.tasks) {
      const haystacks = [t.item ?? "", t.title_ko, t.source_clause];
      const usesAllergen = haystacks.some((h) => h.includes(s.allergen!));
      const isWarningClause = /알레르기|알러지/.test(t.source_clause);
      if (usesAllergen && !isWarningClause) {
        conflicts.push({
          kind: "safety_conflict",
          allergen: s.allergen,
          task_title: t.title_ko,
          message: `알레르기 경고(${s.allergen})와 같은 재료를 쓰는 작업 ‘${t.title_ko}’이(가) 원문에 함께 있습니다. 원문을 확인해 다시 보내야 합니다.`,
        });
      }
    }
  }
  const dedup: SafetyConflict[] = [];
  for (const c of conflicts) {
    if (!dedup.some((d) => d.allergen === c.allergen && d.task_title === c.task_title)) dedup.push(c);
  }
  return { ...structured, safety_conflicts: dedup };
}

// ------------------------- re-apply unit dictionary -------------------------

/** After the manager confirmed a unit, convert quantities across the instruction. */
export function applyUnitDictToQuantity(
  quantity: Quantity | null,
  item: string | null,
  unitDict: UnitDictEntry[],
): Quantity | null {
  if (!quantity || !quantity.unit || quantity.value === null) return quantity;
  const entry = unitDict.find(
    (e) => e.term === quantity.unit && (e.applies_to === item || e.applies_to === "*"),
  );
  if (!entry) return quantity;
  return {
    ...quantity,
    normalized: {
      value: Math.round(quantity.value * entry.per_unit * 1000) / 1000,
      unit: entry.base_unit,
      note: `1${entry.term} = ${entry.per_unit}${entry.base_unit}`,
    },
  };
}

export function applyUnitDictToInstruction(
  structured: StructuredInstruction,
  unitDict: UnitDictEntry[],
): StructuredInstruction {
  const tasks = structured.tasks.map((t) => ({
    ...t,
    quantity: applyUnitDictToQuantity(t.quantity, t.item, unitDict),
  }));
  return { ...structured, tasks };
}

/** Rebuild zod-parsed structured object (keeps defaults consistent). */
export function normalizeStructured(s: StructuredInstruction): StructuredInstruction {
  return StructuredInstructionSchema.parse(s);
}

export { AmbiguitySchema, DeadlineSchema, QuantitySchema, SafetyItemSchema, TaskItemSchema, stripSpaces };
