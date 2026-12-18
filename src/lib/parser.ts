import { ITEM_LEX, enUnitWord } from "./lexicon";
import { extractNumbersEn, isKoreanText, parseInstructionEn, recomputeConflictsEn } from "./parser-en";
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

const KO_NUMS = "한|두|세|네|다섯|여섯|일곱|여덟|아홉|열";
const NUM_TOKENS = `\\d+(?:\\.\\d+)?|${KO_NUMS}`;
const DEADLINE_NUM = `\\d{1,2}|${KO_NUMS}`;

const UNIT_TOKENS =
  "kg|g|ml|mL|L|리터|박스|봉지|솥|인분|개|모|줄|판|바가지|꼬집|줌|스푼|컵|포|망|통|케이스|덩이|쪽|대|마리|근";

// Longer entries first so "조개류" wins over "조개", "땅콩" over "콩", etc.
// (overlap between matches is rejected in detectSafety)
export const ALLERGEN_WORDS = [
  "땅콩",
  "견과류",
  "아몬드",
  "호두",
  "잣",
  "대두",
  "콩",
  "밀가루",
  "밀",
  "계란",
  "달걀",
  "난류",
  "우유",
  "유제품",
  "치즈",
  "버터",
  "생선",
  "고등어",
  "연어",
  "참치",
  "조개류",
  "조개",
  "게",
  "새우",
  "오징어",
  "문어",
  "낙지",
  "복숭아",
  "토마토",
  "메밀",
  "참깨",
  "아황산",
  "돼지고기",
  "닭고기",
  "쇠고기",
  "소고기",
  "키위",
  "바나나",
].sort((a, b) => b.length - a.length);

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

const LOGISTICS_ACTIONS = new Set(["put_in", "take_out", "turn_on", "turn_off"]);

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
  vagueSuggestions?: string[];
  unitSuggestions?: Record<string, string[]>;
}

// ------------------------------ helpers -----------------------------------

function normalizeUnit(unit: string): string {
  if (unit === "mL") return "ml";
  return unit;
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

function splitRawClauses(text: string): Clause[] {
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
  // English source: number words before a unit ("two boxes" → 2) and clock hours ("6 o'clock" → 6 & 18).
  for (const n of extractNumbersEn(text)) out.add(n);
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
  const out: RawQtyMatch[] = [];
  const seen = new Set<number>();
  const push = (m: RegExpExecArray, numIdx: number, unitIdx: number) => {
    const value = parseNumToken(m[numIdx]);
    if (value === null) return;
    const unit = normalizeUnit(m[unitIdx]);
    if (unit === "시") return;
    if (seen.has(m.index)) return;
    seen.add(m.index);
    out.push({ raw: m[0].trim(), value, unit, index: m.index });
  };

  // 1) Arabic digits: 5kg, 1.5L, 500g, 10인분, 1인분씩 ... (no 2-digit cap — "500g" must not become "00g")
  const reDigit = new RegExp(
    `(?<!\\d)(\\d+(?:\\.\\d+)?)\\s*(${UNIT_TOKENS})(?:\\s*씩)?(?![가-힣A-Za-z])`,
    "g",
  );
  let m: RegExpExecArray | null;
  while ((m = reDigit.exec(text)) !== null) push(m, 1, 2);

  // 2) Korean numeral + space + unit: "두 박스", "한 솥", "한 바가지" (requires the space so "네모" is never 4모)
  const reKoSpaced = new RegExp(
    `(?<![가-힣])(${KO_NUMS})\\s+(${UNIT_TOKENS})(?:\\s*씩)?(?![가-힣A-Za-z])`,
    "g",
  );
  while ((m = reKoSpaced.exec(text)) !== null) push(m, 1, 2);

  // 3) Compact Korean counters that are idiomatic without a space: 한개, 두인분 ...
  const reKoCompact = new RegExp(`(?<![가-힣])(${KO_NUMS})(개|인분|명)`, "g");
  while ((m = reKoCompact.exec(text)) !== null) push(m, 1, 2);

  return out.sort((a, b) => a.index - b.index);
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

function to24h(hour: number, minute: number, ampm: string | null): number | null {
  if (["오전", "아침", "새벽"].includes(ampm ?? "")) return (hour === 12 ? 0 : hour) * 60 + minute;
  if (ampm === "밤" && hour === 12) return 0 * 60 + minute; // 밤 12시 = 자정
  if (["오후", "점심", "저녁", "밤"].includes(ampm ?? "")) return (hour < 12 ? hour + 12 : hour) * 60 + minute;
  return null;
}

function findDeadlines(text: string): RawDeadlineMatch[] {
  // Also accepts minutes: "6시 30분 전" / "6시 반"
  const re = new RegExp(
    `(오전|오후|아침|점심|저녁|밤|새벽)?\\s*(${DEADLINE_NUM})\\s*시(?!간)\\s*(?:(\\d{1,2})\\s*분|(반))?\\s*(전|까지|쯤|에)?`,
    "g",
  );
  const out: RawDeadlineMatch[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const hour = parseNumToken(m[2]);
    if (hour === null || hour < 1 || hour > 24) continue;
    const ampm = m[1] ?? null;
    const minute = m[3] ? Number(m[3]) : m[4] === "반" ? 30 : 0;
    if (minute > 59) continue;
    const needsAmPm = !ampm && hour <= 12;
    let time: string | null = null;
    if (!needsAmPm) {
      const totalMin = to24h(hour, minute, ampm) ?? hour * 60 + minute;
      const h = Math.floor((totalMin % 1440) / 60);
      const mm = totalMin % 60;
      time = `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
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
    // "6시 30분" belongs to a deadline, not a duration
    const before = text.slice(Math.max(0, m.index - 8), m.index);
    if (/시\s*$/.test(before)) continue;
    out.push({ raw: m[0].trim(), index: m.index });
  }
  return out;
}

// ------------------------------ locations ----------------------------------

const STORAGE_WORDS = ["보온밥솥", "냉장고", "냉동고", "싱크대", "조리대", "선반", "창고", "워머", "오븐", "튀김기"];

function findLocation(text: string): { location: string; index: number } | null {
  for (const w of STORAGE_WORDS) {
    const m = text.match(new RegExp(`${w}\\s*(?:(\\d+)\\s*(층|번|칸))?`));
    if (m && m.index !== undefined) {
      return { location: m[2] ? `${w} ${m[1]}${m[2]}` : w, index: m.index };
    }
  }
  const m2 = text.match(/(\d+)\s*(층)\s*(?:에|으로|로)?/);
  if (m2 && m2.index !== undefined) return { location: `${m2[1]}층`, index: m2.index };
  return null;
}

// ------------------------------ safety -------------------------------------

function overlap(used: [number, number][], start: number, end: number): boolean {
  return used.some(([s, e]) => start < e && end > s);
}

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

  // Allergy — allergen next to "알레르기/알러지" in either order:
  //   "땅콩 알레르기", "땅콩에 알레르기", "알레르기 있는 땅콩"
  const used: [number, number][] = [];
  for (const allergen of ALLERGEN_WORDS) {
    // (a) allergen (에/는 optional) + 알레르기
    const reA = new RegExp(`(?<![가-힣])${allergen}(?:\\s*(?:에|는|도))?\\s*(?:알레르기|알러지)`);
    const mA = reA.exec(source);
    // (b) 알레르기 ... allergen within a short window (same sentence fragment)
    const reB = new RegExp(`(?:알레르기|알러지)[^.,\\n]{0,14}?(?<![가-힣])${allergen}(?![가-힣])`);
    const mB = reB.exec(source);
    const m = mA ?? mB;
    if (!m) continue;
    const start = m.index;
    const end = m.index + m[0].length;
    if (overlap(used, start, end)) continue;
    used.push([start, end]);
    add(
      "allergy",
      m[0].replace(/\s+/g, " ").trim(),
      `${allergen} 알레르기 — ${allergen} 함유 재료·메뉴 절대 금지`,
      allergen,
    );
  }
  if (/알레르기|알러지/.test(source) && !items.some((i) => i.kind === "allergy")) {
    const idx = source.search(/알레르기|알러지/);
    add("allergy", sentenceAround(source, idx), "알레르기 주의 — 원문에서 재료를 특정하지 못했습니다 (점주 확인 필요)", null);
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
  const stop = new Set(["좀", "잘", "다", "더", "모두", "전부", "각각", "다시", "곧", "빨리", "천천히", "조금", "매우", "아주", "데", "니까", "위해", "해서", "있는데", "있으니까"]);
  const stripParticle = (tok: string): string => {
    if (Object.prototype.hasOwnProperty.call(ITEM_LEX, tok)) return tok; // 갈비, 오이 ... are words, not particles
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
    .replace(/[가-힣A-Za-z0-9]+\s*(?:에|는|도)?\s*(?:알레르기|알러지)\s*(?:손님|고객|있는|있으니까|있어서|있고|있다|있음|있어)?\s*(?:이|가|은|는)?\s*(?:있는\s*)?/g, " ")
    .replace(/(?:손님|고객)\s*(?:이|가|은|는|도)?\s*있(?:으니까|는데|어서|고|음|다|어)?/g, " ")
    .replace(/알레르기|알러지/g, " ")
    .trim();
}

function allActionMatches(text: string): { code: string; ko: string; priority: number; index: number; text: string }[] {
  const out: { code: string; ko: string; priority: number; index: number; text: string }[] = [];
  for (const a of ACTIONS) {
    a.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = a.re.exec(text)) !== null) {
      out.push({ code: a.code, ko: a.ko, priority: a.priority, index: m.index, text: m[0] });
    }
  }
  return out;
}

function hasAnyAction(text: string): boolean {
  return ACTIONS.some((a) => {
    a.re.lastIndex = 0;
    return a.re.test(text);
  });
}

/** "양파 썰고 감자 볶아" → two clauses; logistics verbs ("… 넣고", "… 꺼내서") do not split. */
function splitMultiAction(c: Clause): Clause[] {
  const matches = allActionMatches(c.text).sort((x, y) => x.index - y.index);
  if (matches.length < 2) return [c];
  const boundaries: number[] = [];
  for (let i = 1; i < matches.length; i++) {
    const prev = matches[i - 1];
    const cur = matches[i];
    if (LOGISTICS_ACTIONS.has(prev.code) || LOGISTICS_ACTIONS.has(cur.code)) continue;
    const between = c.text.slice(prev.index + prev.text.length, cur.index);
    const hasItem = Object.keys(ITEM_LEX).some((k) => between.includes(k)) || findQuantities(between).length > 0;
    if (hasItem) boundaries.push(prev.index + prev.text.length);
  }
  if (!boundaries.length) return [c];
  const parts: Clause[] = [];
  let start = 0;
  for (const b of boundaries) {
    const raw = c.text.slice(start, b);
    const trimmed = raw.trim();
    if (trimmed) parts.push({ text: trimmed, start: c.start + start + raw.indexOf(trimmed) });
    start = b;
  }
  const raw = c.text.slice(start);
  const trimmed = raw.trim();
  if (trimmed) parts.push({ text: trimmed, start: c.start + start + raw.indexOf(trimmed) });
  return parts;
}

/** Merge item-only clauses into the next action clause ("양파 2kg, 감자 3kg 썰어") and split multi-action clauses. */
function preprocessClauses(rawClauses: Clause[]): Clause[] {
  const merged: Clause[] = [];
  let pending: Clause | null = null;
  for (const c of rawClauses) {
    const taskText = stripSafetyFragments(c.text);
    if (!taskText) continue; // pure safety fragment ("화기 조심하고", "손 씻고")
    const hasAction = hasAnyAction(taskText);
    const hasDeadline = findDeadlines(c.text).length > 0;
    if (!hasAction && !hasDeadline) {
      // Warning / prohibition clauses are never part of the next task's item name.
      if (/알레르기|알러지|절대|금지|안\s*돼|내보내면/.test(c.text)) continue;
      if (c.text.trim()) {
        pending = pending ? { text: `${pending.text}, ${c.text}`, start: pending.start } : c;
      }
      continue;
    }
    if (hasAction && pending) {
      merged.push({ text: `${pending.text}, ${c.text}`, start: pending.start });
      pending = null;
      continue;
    }
    merged.push(c);
  }
  if (pending) merged.push(pending);
  const out: Clause[] = [];
  for (const c of merged) out.push(...splitMultiAction(c));
  return out;
}

// ------------------------------ main parse ---------------------------------

export function parseInstruction(
  sourceText: string,
  unitDict: UnitDictEntry[] = [],
  opts: ParseOptions = {},
): StructuredInstruction {
  // Language dispatch: Hangul present → Korean parser (unchanged); otherwise → English parser.
  if (!isKoreanText(sourceText)) return parseInstructionEn(sourceText, unitDict, opts);
  return parseInstructionKo(sourceText, unitDict, opts);
}

function parseInstructionKo(
  sourceText: string,
  unitDict: UnitDictEntry[] = [],
  opts: ParseOptions = {},
): StructuredInstruction {
  const source = sourceText.replace(/\r\n/g, "\n").trim();
  const safety = detectSafety(source);
  const clauses = preprocessClauses(splitRawClauses(source));

  const tasks: TaskItem[] = [];
  const ambiguities: Ambiguity[] = [];
  const globalDeadlines: RawDeadlineMatch[] = [];
  let ambCounter = 0;
  const nextAmbId = () => `amb-${++ambCounter}`;

  let taskCounter = 0;

  // Allergy warning without a recognisable allergen → ask the manager (fail-closed)
  if (safety.some((s) => s.kind === "allergy" && !s.allergen)) {
    ambiguities.push({
      id: nextAmbId(),
      kind: "safety",
      task_id: null,
      term: "알레르기",
      item: null,
      unit: null,
      base_unit: null,
      question_ko: "알레르기 주의 대상 재료가 무엇인가요? (원문에서 재료를 특정하지 못했습니다)",
      suggestions: ALLERGEN_WORDS.slice(0, 5),
      resolved: false,
      answer: null,
      resolution_ko: null,
      resolved_at: null,
    });
  }

  for (const clause of clauses) {
    const taskText = stripSafetyFragments(clause.text);
    if (!taskText) continue;

    const actionMatches = allActionMatches(clause.text);
    const deadlines = findDeadlines(clause.text);
    const durations = findDurations(clause.text);
    const vagueMatches: { term: string; index: number }[] = [];
    for (const m of clause.text.matchAll(VAGUE_REGEX)) {
      vagueMatches.push({ term: m[0], index: m.index ?? 0 });
    }

    // A clause with no kitchen action is not a task (it may carry a global deadline).
    if (!actionMatches.length) {
      globalDeadlines.push(...deadlines);
      continue;
    }

    // Main action = highest priority (prep actions win over logistics like 넣기/꺼내기)
    actionMatches.sort((a, b) => a.priority - b.priority || a.index - b.index);
    const main = actionMatches[0];

    // Destination location only ("냉장고 2층에 넣고"), not an origin ("냉동고에서 꺼내서")
    const locMatch = findLocation(clause.text);
    let location: string | null = null;
    if (locMatch) {
      const after = clause.text.slice(locMatch.index + locMatch.location.length);
      const isDestination = /(넣|담|두|놓|보관|올려|올리|채워|붓)/.test(after) || main.code === "put_in";
      if (isDestination) location = locMatch.location;
    }
    const duration = durations.length ? durations[0].raw : null;

    // --- quantities (a clause can contain several: "양파 2kg, 감자 3kg 썰어") ---
    const quantities = findQuantities(taskText);
    const segments: { text: string; qty: RawQtyMatch | null; offset: number }[] = [];
    if (quantities.length <= 1) {
      segments.push({ text: taskText, qty: quantities[0] ?? null, offset: 0 });
    } else {
      for (let i = 0; i < quantities.length; i++) {
        const q = quantities[i];
        const from = i === 0 ? 0 : quantities[i - 1].index + quantities[i - 1].raw.length;
        const to = i === quantities.length - 1 ? taskText.length : q.index + q.raw.length;
        const slice = taskText.slice(from, to).replace(/^[\s,]+/, "");
        segments.push({ text: slice, qty: q, offset: from });
      }
    }

    for (const seg of segments) {
      const id = `task-${++taskCounter}`;
      const q = seg.qty;

      // Where does the item name end inside this segment?
      const qtyIdx = q ? seg.text.indexOf(q.raw) : -1;
      const vagueInSeg = [...seg.text.matchAll(VAGUE_REGEX)].map((m) => m.index ?? Infinity);
      const actionInSeg = allActionMatches(seg.text).map((a) => a.index);
      const itemEndCandidates = [qtyIdx >= 0 ? qtyIdx : Infinity, vagueInSeg[0] ?? Infinity, actionInSeg[0] ?? Infinity];
      const itemEnd = Math.min(...itemEndCandidates, seg.text.length);
      const itemRaw = Number.isFinite(itemEnd) ? seg.text.slice(0, itemEnd) : seg.text;
      // A deadline inside the same clause ("6시 30분 전에 끝내고 양파 썰어") is not part of the item name.
      const itemNoDeadline = itemRaw.replace(
        new RegExp(
          `(?:오전|오후|아침|점심|저녁|밤|새벽)?\\s*(?:${DEADLINE_NUM})\\s*시(?!간)\\s*(?:(?:\\d{1,2})\\s*분|반)?\\s*(?:(?:전|까지|쯤)(?:에|까지)?|에)?\\s*(?:끝내(?:고|라|서|기)?)?`,
          "g",
        ),
        " ",
      );
      const item = cleanItemText(itemNoDeadline);

      // --- quantity ---
      let quantity: Quantity | null = null;
      if (q) {
        quantity = {
          raw: q.raw,
          value: q.value,
          unit: q.unit,
          clarified: false,
          normalized: null,
          span: { start: clause.start + seg.offset + Math.max(0, qtyIdx), end: clause.start + seg.offset + Math.max(0, qtyIdx) + q.raw.length },
        };
        if (STORE_DEPENDENT_UNITS.includes(q.unit as (typeof STORE_DEPENDENT_UNITS)[number])) {
          const entry = unitDict.find((e) => e.term === q.unit && (e.applies_to === item || e.applies_to === "*"));
          if (entry) {
            quantity.normalized = {
              value: Math.round(q.value * entry.per_unit * 1000) / 1000,
              unit: entry.base_unit,
              note: `1${entry.term} = ${entry.per_unit}${entry.base_unit}`,
            };
          } else {
            const base = UNIT_BASE[q.unit] ?? "개";
            const suggestions = opts.unitSuggestions?.[q.unit] ?? [`10${base}`, `5${base}`, `20${base}`];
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
      let vagueForTask: string | null = null;
      for (const v of vagueMatches) {
        if (vagueForTask) break;
        if (q && v.index >= clause.start + seg.offset && quantities.length > 1 && v.index < clause.start + seg.offset + seg.text.length) {
          // keep only the vague word inside this segment when the clause was split
        }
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
    const mm = String(d.minute ?? 0).padStart(2, "0");
    const pmHour = d.hour! < 12 ? d.hour! + 12 : d.hour!;
    const amHour = d.hour === 12 ? 0 : d.hour!;
    const amLabel = `${String(amHour).padStart(2, "0")}:${mm}`;
    const pmLabel = `${String(pmHour).padStart(2, "0")}:${mm}`;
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
  if (!isKoreanText(structured.source_text)) return recomputeConflictsEn(structured);
  const conflicts: SafetyConflict[] = [];
  for (const s of structured.safety) {
    if (s.kind !== "allergy" || !s.allergen) continue;
    for (const t of structured.tasks) {
      const haystacks = [t.item ?? "", t.title_ko, t.source_clause];
      const usesAllergen = haystacks.some((h) => h.includes(s.allergen!));
      // NOTE: no exemption for clauses that also mention "알레르기" — a one-sentence
      // instruction like "새우 알레르기 손님 있는데 새우 볶음밥 만들어" must block too.
      if (usesAllergen) {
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

export function applyUnitDictToQuantity(
  quantity: Quantity | null,
  item: string | null,
  unitDict: UnitDictEntry[],
): Quantity | null {
  if (!quantity || !quantity.unit || quantity.value === null) return quantity;
  const entry = unitDict.find((e) => e.term === quantity.unit && (e.applies_to === item || e.applies_to === "*"));
  if (!entry) return quantity;
  return {
    ...quantity,
    normalized: {
      value: Math.round(quantity.value * entry.per_unit * 1000) / 1000,
      unit: entry.base_unit,
      note: /^[A-Za-z]/.test(entry.term)
        ? `1 ${entry.term} = ${entry.per_unit} ${enUnitWord(entry.base_unit, entry.per_unit)}`
        : `1${entry.term} = ${entry.per_unit}${entry.base_unit}`,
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

export { AmbiguitySchema, DeadlineSchema, QuantitySchema, SafetyItemSchema, TaskItemSchema };
