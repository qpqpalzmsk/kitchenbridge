import { enUnitWord } from "./lexicon";
import type { ParseOptions } from "./parser";
import type {
  Ambiguity,
  Deadline,
  Quantity,
  SafetyConflict,
  SafetyItem,
  StructuredInstruction,
  TaskItem,
  UnitDictEntry,
} from "./schema";

// ---------------------------------------------------------------------------
// KitchenBridge — deterministic ENGLISH instruction parser
//
// Same principle as the Korean parser: the source text is the only source of
// truth. Numbers, units, times, locations and allergens are extracted with
// rules; vague words / store-dependent units / am-pm-less times become
// clarification questions (fail-closed). Server-generated strings (questions,
// suggestions, safety text, conflict messages) are produced in English here.
//
// Field names ending in `_ko` are kept for schema compatibility: for an
// English source they hold the ENGLISH canonical text (see docs: the *_ko
// names are a legacy naming, `source_lang` distinguishes the language).
// ---------------------------------------------------------------------------

export const HAS_HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3\ua960-\ua97f\ud7b0-\ud7ff\uffa0-\uffdc]/;

export function isKoreanText(text: string): boolean {
  return HAS_HANGUL.test(text);
}

// ------------------------------ numbers words ------------------------------

const EN_NUM: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, single: 1,
};
const EN_NUM_RE = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|single";

// ------------------------------ units ---------------------------------------

const UNIT_CANON: Record<string, string> = {
  kg: "kg", kilogram: "kg", kilograms: "kg", kilo: "kg", kilos: "kg",
  g: "g", gram: "g", grams: "g",
  ml: "ml", milliliter: "ml", milliliters: "ml", millilitre: "ml", millilitres: "ml",
  l: "L", liter: "L", liters: "L", litre: "L", litres: "L",
  box: "box", boxes: "box",
  bag: "bag", bags: "bag",
  pot: "pot", pots: "pot",
  serving: "serving", servings: "serving",
  piece: "piece", pieces: "piece",
  tray: "tray", trays: "tray",
  pack: "pack", packs: "pack",
  cup: "cup", cups: "cup",
  spoon: "spoon", spoons: "spoon",
  pinch: "pinch", pinches: "pinch",
  handful: "handful", handfuls: "handful",
  bunch: "bunch", bunches: "bunch",
  bottle: "bottle", bottles: "bottle",
  can: "can", cans: "can",
  tub: "tub", tubs: "tub",
  case: "case", cases: "case",
  plate: "plate", plates: "plate",
  pan: "pan", pans: "pan",
  bowl: "bowl", bowls: "bowl",
};
const UNIT_KEYS_SRC = Object.keys(UNIT_CANON)
  .sort((a, b) => b.length - a.length)
  .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");

const QTY_RE = new RegExp(
  `(?<![\\w-])(\\d+(?:\\.\\d+)?|${EN_NUM_RE})\\s*-?\\s*(${UNIT_KEYS_SRC})(?![\\w])`,
  "gi",
);

/** Units whose meaning depends on the store ("1 box = ? kg", "1 pot = ? servings"). */
export const STORE_DEPENDENT_UNITS_EN: Record<string, string> = {
  box: "kg",
  bag: "g",
  pot: "serving",
  tray: "piece",
  pack: "piece",
  case: "piece",
  tub: "piece",
  bunch: "piece",
  plate: "serving",
  cup: "ml",
  spoon: "ml",
  pinch: "g",
  handful: "g",
};

const VAGUE_RE =
  /\b(as needed|to taste|a little|a bit|some|approximately|roughly|generously|as you like|to your liking)\b/gi;

// ------------------------------ actions -------------------------------------

type ActionDefEn = { code: string; en: string; priority: number; re: RegExp };

const ACTIONS_EN: ActionDefEn[] = [
  { code: "slice", en: "Slice", priority: 10, re: /\bslic(?:e|es|ed|ing)\b/gi },
  { code: "chop", en: "Chop", priority: 11, re: /\bchop(?:s|ped|ping)?\b|\bminc(?:e|es|ed|ing)\b/gi },
  { code: "boil", en: "Boil", priority: 12, re: /\bboil(?:s|ed|ing)?\b|\bsimmer(?:s|ed|ing)?\b/gi },
  { code: "marinate", en: "Marinate", priority: 13, re: /\bmarinat(?:e|es|ed|ing)\b/gi },
  { code: "thaw", en: "Thaw", priority: 14, re: /\bthaw(?:s|ed|ing)?\b|\bdefrost(?:s|ed|ing)?\b/gi },
  { code: "portion", en: "Portion", priority: 15, re: /\bportion(?:s|ed|ing)?\b/gi },
  { code: "stirfry", en: "Stir-fry", priority: 16, re: /\bstir[- ]?fr(?:y|ies|ied|ying)\b/gi },
  // "fried" as an adjective ("shrimp fried rice") is NOT an action; "stir-fried" belongs to stirfry.
  { code: "fry", en: "Fry", priority: 17, re: /(?<!stir[- ])\b(?:deep[- ]?)?fr(?:y|ies|ying)\b|\b(?<!stir[- ])fried\b(?!\s+rice)/gi },
  { code: "blanch", en: "Blanch", priority: 18, re: /\bblanch(?:es|ed|ing)?\b/gi },
  { code: "prepare", en: "Prepare", priority: 19, re: /\bprepar(?:e|es|ed|ing)\b|\bset up\b/gi },
  { code: "prepare", en: "Make", priority: 19, re: /\b(?:make|makes|made)\b/gi },
  { code: "cook", en: "Cook", priority: 20, re: /\bcook(?:s|ed|ing)?\b/gi },
  { code: "heat", en: "Reheat", priority: 21, re: /\b(?:re)?heat(?:s|ed|ing)?\b/gi },
  { code: "wash", en: "Wash", priority: 22, re: /\bwash(?:es|ed|ing)?\b/gi },
  {
    code: "wipe",
    en: "Wipe",
    priority: 23,
    re: /\bwipe(?:s|d|ing)?\b|\bclean(?:s|ed|ing)?\b|\bmop(?:s|ped|ping)?\b|\bsweep(?:s|ing|t)?\b/gi,
  },
  {
    code: "take_out",
    en: "Take out",
    priority: 30,
    re: /\btake\b(?:\s+[\w-]+){0,5}?\s+out\b|\btake\s+out\b|\bremove\b/gi,
  },
  { code: "put_in", en: "Put in", priority: 31, re: /\bput\b|\bplace\b|\bstore\b|\badd\b|\btransfer\b/gi },
  { code: "turn_on", en: "Turn on", priority: 32, re: /\bturn on\b|\bswitch on\b/gi },
  { code: "turn_off", en: "Turn off", priority: 32, re: /\bturn off\b|\bswitch off\b/gi },
];

const PREP_ACTIONS_EN = new Set(["boil", "slice", "chop", "marinate", "thaw", "portion", "stirfry", "fry", "blanch", "prepare", "cook"]);
const LOGISTICS_ACTIONS_EN = new Set(["put_in", "take_out", "turn_on", "turn_off"]);

const EN_ITEM_HINTS = [
  "onion", "galbi", "kimchi", "shrimp", "pork", "beef", "chicken", "peanut", "seasoning", "kitchen floor",
  "floor", "rice", "stew", "soup", "fish", "egg", "noodle", "sauce", "water", "potato", "carrot", "cabbage",
];

// ------------------------------ crowds -------------------------------------

export const ALLERGEN_WORDS_EN: string[] = [
  "peanut", "peanuts", "tree nuts", "tree nut", "almond", "almonds", "walnut", "walnuts", "pine nut", "pine nuts",
  "soy", "soybean", "soybeans", "wheat", "flour", "egg", "eggs", "milk", "dairy", "cheese", "butter", "fish",
  "mackerel", "salmon", "tuna", "shellfish", "clam", "clams", "crab", "shrimp", "shrimps", "squid", "octopus",
  "peach", "tomato", "tomatoes", "buckwheat", "sesame", "sulfite", "sulfites", "pork", "chicken", "beef", "kiwi",
  "banana", "lobster", "oyster", "oysters", "mussel", "mussels", "scallop", "scallops",
].sort((a, b) => b.length - a.length);

const ALLERGEN_CANON: Record<string, string> = {
  peanuts: "peanut", "tree nuts": "tree nuts", "tree nut": "tree nuts", almonds: "almond", walnuts: "walnut",
  "pine nuts": "pine nut", soybeans: "soy", soybean: "soy", eggs: "egg", clams: "clam", shrimps: "shrimp",
  tomatoes: "tomato", sulfites: "sulfite", oysters: "oyster", mussels: "mussel", scallops: "scallop",
};

function canonAllergen(w: string): string {
  const k = w.toLowerCase();
  return ALLERGEN_CANON[k] ?? k;
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

function sentenceAroundEn(text: string, index: number): string {
  let start = index;
  while (start > 0 && !".\n!?".includes(text[start - 1])) start--;
  let end = index;
  while (end < text.length && !".\n!?".includes(text[end])) end++;
  return text.slice(start, end).trim();
}

// ------------------------------ safety -------------------------------------

function overlapRange(used: [number, number][], start: number, end: number): boolean {
  return used.some(([s, e]) => start < e && end > s);
}

export function detectSafetyEn(source: string): SafetyItem[] {
  const items: SafetyItem[] = [];
  const seenAllergens = new Set<string>();
  const add = (kind: SafetyItem["kind"], original: string, textEn: string, allergen: string | null = null) => {
    items.push({
      id: `safe-${items.length + 1}`,
      kind,
      allergen,
      text_ko: textEn,
      detail_ko: original,
      original,
      mandatory_readback: true,
    });
  };

  const used: [number, number][] = [];
  for (const w of ALLERGEN_WORDS_EN) {
    const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const reA = new RegExp(`\\b${esc}\\s+allerg(?:y|ies|ic)\\b`, "i");
    const reB = new RegExp(`\\ballerg(?:y|ies|ic)\\s+to\\s+${esc}\\b`, "i");
    const reC = new RegExp(`\\ballerg(?:y|ies|ic)\\b[^.!?\\n]{0,28}?\\b${esc}\\b`, "i");
    const m = reA.exec(source) ?? reB.exec(source) ?? reC.exec(source);
    if (!m) continue;
    const start = m.index;
    const end = m.index + m[0].length;
    if (overlapRange(used, start, end)) continue;
    const allergen = canonAllergen(w);
    if (seenAllergens.has(allergen)) continue;
    seenAllergens.add(allergen);
    used.push([start, end]);
    add(
      "allergy",
      m[0].replace(/\s+/g, " ").trim(),
      `${cap(allergen)} allergy — NEVER use or serve any ingredient or dish containing ${allergen}`,
      allergen,
    );
  }
  if (/allerg/i.test(source) && !items.some((i) => i.kind === "allergy")) {
    const idx = source.search(/allerg/i);
    add(
      "allergy",
      sentenceAroundEn(source, idx),
      "Allergy caution — the allergen could not be identified in the source (manager confirmation needed)",
      null,
    );
  }

  const rules: { kind: SafetyItem["kind"]; re: RegExp; text: string }[] = [
    { kind: "fire", re: /\b(flame|fire|gas stove|burners?|open flame)\b/i, text: "Fire & gas — mind the flame; turn off after use" },
    { kind: "knife", re: /\b(knife|knives|sharp blade|cut yourself)\b/i, text: "Knife — be careful not to cut yourself" },
    { kind: "hot", re: /\b(hot (?:oil|water|pot|pan)|boiling water|burn yourself|scald)\b/i, text: "Hot — risk of burns" },
    { kind: "hygiene", re: /\b(wash (?:your )?hands?|hand hygiene|hygiene|gloves|sanitize[rz]?)\b/i, text: "Hygiene — wash hands, wear gloves" },
  ];
  for (const r of rules) {
    const m = r.re.exec(source);
    if (m) add(r.kind, sentenceAroundEn(source, m.index), r.text);
  }
  return items;
}

/** Remove safety-only fragments so "Watch the flame and wash your hands." is not a task. */
export function stripSafetyFragmentsEn(text: string): string {
  return text
    .replace(/\bwatch (?:out for )?(?:the )?(?:flame|fire)\b/gi, " ")
    .replace(/\b(?:always )?wash (?:your |hands? )?hands?\b/gi, " ")
    .replace(/\bthere (?:is|are|'s) (?:a )?(?:customer|guest|person)[^.!?\n]*?\ballerg(?:y|ies|ic)\b[^.!?\n]*/gi, " ")
    .replace(/\b(?:a |an )?(?:customer|guest) (?:with|has|having) (?:a |an )?[a-z ]*allerg(?:y|ies|ic)\b/gi, " ")
    .replace(/\b(?:never|do not|don't|must not|mustn't|shall not)\b[^.!?\n]*?\b(?:serve|send out|use|give out|sell)\b[^.!?\n]*/gi, " ")
    .replace(/\ballerg(?:y|ies|ic)\b/gi, " ")
    .replace(/\b(?:wear|use) gloves\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ------------------------------ helpers -------------------------------------

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

interface Clause {
  text: string;
  start: number;
}

function splitRawClausesEn(text: string): Clause[] {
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

interface RawQtyMatchEn {
  raw: string;
  value: number;
  unit: string;
  index: number;
}

function findQuantitiesEn(text: string): RawQtyMatchEn[] {
  const out: RawQtyMatchEn[] = [];
  const seen = new Set<number>();
  QTY_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = QTY_RE.exec(text)) !== null) {
    const tok = m[1].toLowerCase();
    const value = /^\d/.test(tok) ? Number(tok) : EN_NUM[tok];
    if (value == null || !Number.isFinite(value)) continue;
    const unit = UNIT_CANON[m[2].toLowerCase()];
    if (!unit) continue;
    if (seen.has(m.index)) continue;
    seen.add(m.index);
    out.push({ raw: m[0].trim(), value, unit, index: m.index });
  }
  return out.sort((a, b) => a.index - b.index);
}

interface RawDeadlineEn {
  raw: string;
  hour: number;
  minute: number;
  ampm: string | null;
  needsAmPm: boolean;
  time: string | null;
  index: number;
}

const DEADLINE_EN_RE =
  /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b(\d{1,2})(?::(\d{2}))?\s*(o'?clock)\b|(?<!\d)(\d{1,2}):(\d{2})(?!\d)/gi;

function findDeadlinesEn(text: string): RawDeadlineEn[] {
  const out: RawDeadlineEn[] = [];
  DEADLINE_EN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = DEADLINE_EN_RE.exec(text)) !== null) {
    let hour: number;
    let minute = 0;
    let ampm: string | null = null;
    if (m[3]) {
      hour = Number(m[1]);
      minute = m[2] ? Number(m[2]) : 0;
      ampm = m[3].toLowerCase();
    } else if (m[6]) {
      hour = Number(m[4]);
      minute = m[5] ? Number(m[5]) : 0;
    } else {
      hour = Number(m[7]);
      minute = Number(m[8]);
    }
    if (!Number.isFinite(hour) || hour < 0 || hour > 24) continue;
    if (minute > 59) continue;
    const needsAmPm = !ampm && hour <= 12;
    let time: string | null = null;
    if (!needsAmPm) {
      let h = hour;
      if (ampm === "pm" && h < 12) h += 12;
      if (ampm === "am" && h === 12) h = 0;
      time = `${String(h % 24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    }
    out.push({ raw: m[0].trim(), hour, minute, ampm, needsAmPm, time, index: m.index });
  }
  return out;
}

function findDurationsEn(text: string): { raw: string; index: number }[] {
  const re = /\b(\d+(?:\.\d+)?)\s*(minutes?|mins?|hours?|hrs?)\b/gi;
  const out: { raw: string; index: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    out.push({ raw: m[0].trim(), index: m.index });
  }
  return out;
}

type LocMatch = { location: string; index: number };

function findLocationEn(text: string): LocMatch | null {
  const re =
    /\b(fridge|refrigerator|freezer|sink|countertop|counter|shelf|storage|warmer|rice cooker|oven|fryer|walk-in)\b(?:\s*(?:shelf|rack|layer|no\.?)\s*(\d+))?/i;
  const m = re.exec(text);
  if (!m || m.index === undefined) return null;
  let base = m[1].toLowerCase();
  if (base === "refrigerator") base = "fridge";
  if (base === "countertop") base = "counter";
  const n = m[2];
  const location = base === "shelf" ? `shelf${n ? ` ${n}` : ""}` : `${base}${n ? ` shelf ${n}` : ""}`;
  return { location, index: m.index };
}

function allActionMatchesEn(text: string): { code: string; en: string; priority: number; index: number; text: string }[] {
  const out: { code: string; en: string; priority: number; index: number; text: string }[] = [];
  for (const a of ACTIONS_EN) {
    a.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = a.re.exec(text)) !== null) {
      if (!m[0]) break;
      out.push({ code: a.code, en: a.en, priority: a.priority, index: m.index, text: m[0] });
    }
  }
  return out;
}

function hasAnyActionEn(text: string): boolean {
  return ACTIONS_EN.some((a) => {
    a.re.lastIndex = 0;
    const m = a.re.test(text);
    a.re.lastIndex = 0;
    return m;
  });
}

const PRONOUNS = new Set(["it", "them", "they", "this", "that", "these", "those", "everything", "all", "both", "one", "ones"]);

function cleanItemEn(raw: string): string | null {
  let t = raw.trim().toLowerCase();
  t = t.replace(/^(?:(?:the|a|an|some|any|this|that|these|those|its|your|our|all|both)\s+)+/i, "");
  t = t.replace(/\s+(?:of|for|with|in|on|into|to|from|and|then)$/i, "");
  t = t.replace(/[.,;:!?]+$/g, "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (PRONOUNS.has(t)) return null;
  if (/^\d/.test(t)) return null;
  const words = t.split(" ").filter(Boolean);
  if (words.length > 5) return words.slice(0, 5).join(" ");
  if (t.length < 2) return null;
  return t;
}

const ITEM_STOP_WORDS =
  /\b(?:for|on|onto|into|in|out|to|from|with|at|before|by|after|and|then|until|inside|over|under|again|properly|well|together)\b/i;

function extractItemEn(
  text: string,
  main: { code: string; en: string; priority: number; index: number; text: string },
  qty: RawQtyMatchEn | null,
  vague: { index: number }[],
): string | null {
  // 1) "<qty> of <item>" — "5 kg of galbi", "two boxes of onions", "one pot of kimchi stew"
  if (qty) {
    const re = new RegExp(
      `${escapeRe(qty.raw)}\\s+of\\s+([a-z][a-z0-9' -]*?)(?=\\s+(?:out|in|into|on|onto|to|for|from|with|at|before|by|after|then|and|or|over|under)\\b|[,.;!?]|$)`,
      "i",
    );
    const m = re.exec(text);
    if (m) {
      const it = cleanItemEn(m[1]);
      if (it) return it;
    }
  }
  // 2) the object right after an action verb (main action first, then the others in order)
  const acts = allActionMatchesEn(text);
  const ordered = [...acts].sort((a, b) => (a === main ? -1 : b === main ? 1 : a.index - b.index));
  for (const a of ordered) {
    const from = a.index + a.text.length;
    let rest = text.slice(from);
    // boundaries inside the rest
    let cut = rest.length;
    const consider = (idx: number) => {
      if (idx >= 0 && idx < cut) cut = idx;
    };
    for (const other of acts) {
      if (other.index >= from) consider(other.index - from);
    }
    if (qty && qty.index >= from) consider(qty.index - from);
    for (const v of vague) if (v.index >= from) consider(v.index - from);
    const stop = ITEM_STOP_WORDS.exec(rest);
    if (stop) consider(stop.index);
    rest = rest.slice(0, cut);
    const it = cleanItemEn(rest);
    if (it) return it;
  }
  return null;
}

function baseUnitLabelEn(base: string): string {
  if (base === "serving") return "servings";
  if (base === "piece") return "pieces";
  return base;
}

// ------------------------------ main parse ---------------------------------

export function parseInstructionEn(
  sourceTextRaw: string,
  unitDict: UnitDictEntry[] = [],
  opts: ParseOptions = {},
): StructuredInstruction {
  const sourceText = sourceTextRaw.replace(/\r\n/g, "\n").trim();
  // Parsing copy: protect "p.m."/"a.m." from the sentence splitter and normalise smart quotes.
  const work = sourceText
    .replace(/\b([ap])\.\s?m\./gi, "$1m")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"');

  const safety = detectSafetyEn(sourceText);
  const clauses = preprocessClausesEn(splitRawClausesEn(work));

  const tasks: TaskItem[] = [];
  const ambiguities: Ambiguity[] = [];
  const globalDeadlines: RawDeadlineEn[] = [];
  let ambCounter = 0;
  const nextAmbId = () => `amb-${++ambCounter}`;
  let taskCounter = 0;

  if (safety.some((s) => s.kind === "allergy" && !s.allergen)) {
    ambiguities.push({
      id: nextAmbId(),
      kind: "safety",
      task_id: null,
      term: "allergy",
      item: null,
      unit: null,
      base_unit: null,
      question_ko: "Which ingredient is the allergy warning about? (The source does not name the allergen)",
      suggestions: ["peanut", "shrimp", "milk", "egg", "soy"],
      resolved: false,
      answer: null,
      resolution_ko: null,
      resolved_at: null,
    });
  }

  for (const clause of clauses) {
    const taskText = stripSafetyFragmentsEn(clause.text);
    if (!taskText) continue;

    const actionMatches = allActionMatchesEn(taskText);
    const deadlines = findDeadlinesEn(taskText);
    const durations = findDurationsEn(taskText);
    const vagueMatches: { term: string; index: number }[] = [];
    for (const m of taskText.matchAll(VAGUE_RE)) {
      vagueMatches.push({ term: m[0], index: m.index ?? 0 });
    }

    if (!actionMatches.length) {
      globalDeadlines.push(...deadlines);
      continue;
    }

    actionMatches.sort((a, b) => a.priority - b.priority || a.index - b.index);
    const main = actionMatches[0];

    const locMatch = findLocationEn(taskText);
    let location: string | null = null;
    if (locMatch) {
      const before = taskText.slice(0, locMatch.index);
      const hasPut = actionMatches.some((a) => a.code === "put_in") || /\b(?:put|place|store|keep|leave)\b/i.test(before);
      if (hasPut) location = locMatch.location;
    }
    const duration = durations.length ? durations[0].raw : null;

    const quantities = findQuantitiesEn(taskText);
    const segments: { text: string; qty: RawQtyMatchEn | null; offset: number }[] = [];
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
      const segVague = vagueMatches
        .filter((v) => v.index >= seg.offset && v.index < seg.offset + seg.text.length)
        .map((v) => ({ index: v.index - seg.offset, term: v.term }));
      const item = extractItemEn(seg.text, main, q, segVague);

      let quantity: Quantity | null = null;
      if (q) {
        const qtyIdx = Math.max(0, seg.text.indexOf(q.raw));
        quantity = {
          raw: q.raw,
          value: q.value,
          unit: q.unit,
          clarified: false,
          normalized: null,
          span: { start: clause.start + seg.offset + qtyIdx, end: clause.start + seg.offset + qtyIdx + q.raw.length },
        };
        const storeBase = STORE_DEPENDENT_UNITS_EN[q.unit];
        if (storeBase) {
          const entry = unitDict.find((e) => e.term === q.unit && (e.applies_to === item || e.applies_to === "*"));
          if (entry) {
            quantity.normalized = {
              value: Math.round(q.value * entry.per_unit * 1000) / 1000,
              unit: entry.base_unit,
              note: `1 ${entry.term} = ${entry.per_unit} ${enUnitWord(entry.base_unit, entry.per_unit)}`,
            };
          } else {
            const base = storeBase;
            const baseLabel = baseUnitLabelEn(base);
            const defaults =
              base === "kg" || base === "g" || base === "ml" || base === "L"
                ? [`10${base}`, `5${base}`, `20${base}`]
                : [`10 ${baseLabel}`, `5 ${baseLabel}`, `20 ${baseLabel}`];
            const suggestions = opts.unitSuggestions?.[q.unit] ?? defaults;
            ambiguities.push({
              id: nextAmbId(),
              kind: "unit",
              task_id: id,
              term: q.unit,
              item,
              unit: q.unit,
              base_unit: base,
              question_ko: `How many ${baseLabel} is 1 ${q.unit}${item ? ` of ${item}` : ""}? (Store units vary)`,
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

      let vagueForTask: string | null = null;
      for (const v of segVague) {
        if (vagueForTask) break;
        vagueForTask = v.term;
        const suggestions =
          opts.vagueSuggestions && opts.vagueSuggestions.length
            ? opts.vagueSuggestions
            : ["100 g per 1 kg", "50 g per 1 kg", "a handful (about 30 g)"];
        ambiguities.push({
          id: nextAmbId(),
          kind: "vague",
          task_id: id,
          term: v.term,
          item,
          unit: null,
          base_unit: null,
          question_ko: `‘${v.term}’ — please give the store's standard amount. (e.g. how many g or ml per 1 kg)`,
          suggestions,
          resolved: false,
          answer: null,
          resolution_ko: null,
          resolved_at: null,
        });
      }

      if (!quantity && !vagueForTask && PREP_ACTIONS_EN.has(main.code)) {
        ambiguities.push({
          id: nextAmbId(),
          kind: "quantity",
          task_id: id,
          term: "no quantity",
          item,
          unit: null,
          base_unit: null,
          question_ko: `The source gives no quantity for ‘${item ?? main.en}’. How many pieces / servings?`,
          suggestions: [],
          resolved: false,
          answer: null,
          resolution_ko: null,
          resolved_at: null,
        });
      }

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

      const title = [main.en, item, q ? `(${q.raw})` : null].filter(Boolean).join(" ");

      tasks.push({
        id,
        title_ko: title,
        item,
        action_ko: main.en,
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

  const seenDeadlineRaws = new Set<string>();
  for (const t of tasks) {
    const d = t.deadline;
    if (!d || !d.needs_am_pm || d.time) continue;
    if (seenDeadlineRaws.has(d.raw)) continue;
    seenDeadlineRaws.add(d.raw);
    const mm = String(d.minute ?? 0).padStart(2, "0");
    const pmHour = d.hour! < 12 ? d.hour! + 12 : d.hour!;
    const amHour = d.hour === 12 ? 0 : d.hour!;
    const pmLabel = `${String(pmHour).padStart(2, "0")}:${mm}`;
    const amLabel = `${String(amHour).padStart(2, "0")}:${mm}`;
    ambiguities.push({
      id: nextAmbId(),
      kind: "time",
      task_id: null,
      term: d.raw,
      item: null,
      unit: null,
      base_unit: null,
      question_ko: `Does ‘${d.raw}’ mean before ${pmLabel} today or before ${amLabel} today?`,
      suggestions: [`today before ${pmLabel}`, `today before ${amLabel}`],
      resolved: false,
      answer: null,
      resolution_ko: null,
      resolved_at: null,
    });
  }

  return recomputeConflictsEn({
    source_text: sourceText,
    tasks,
    safety,
    ambiguities,
    safety_conflicts: [],
    grounding: { numbers_in_source: extractNumbersEn(sourceText), violations: [] },
    parser: "deterministic",
    parser_note: null,
  });
}

function splitMultiActionEn(c: Clause): Clause[] {
  const matches = allActionMatchesEn(c.text).sort((x, y) => x.index - y.index);
  if (matches.length < 2) return [c];
  const boundaries: number[] = [];
  for (let i = 1; i < matches.length; i++) {
    const prev = matches[i - 1];
    const cur = matches[i];
    if (LOGISTICS_ACTIONS_EN.has(prev.code) || LOGISTICS_ACTIONS_EN.has(cur.code)) continue;
    const between = c.text.slice(prev.index + prev.text.length, cur.index);
    const lower = between.toLowerCase();
    const hasItem = EN_ITEM_HINTS.some((k) => lower.includes(k)) || findQuantitiesEn(between).length > 0;
    if (!hasItem) continue;
    // split right before the last "and"/"then" that joins the two actions ("... and wipe the kitchen floor")
    const andIdx = lower.lastIndexOf(" and ");
    const thenIdx = lower.lastIndexOf(" then ");
    const conjIdx = Math.max(andIdx, thenIdx);
    if (conjIdx >= 0) boundaries.push(prev.index + prev.text.length + conjIdx + 1);
    else boundaries.push(prev.index + prev.text.length);
  }
  if (!boundaries.length) return [c];
  const parts: Clause[] = [];
  let start = 0;
  for (const b of [...new Set(boundaries)].sort((a, b2) => a - b2)) {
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

function preprocessClausesEn(rawClauses: Clause[]): Clause[] {
  const merged: Clause[] = [];
  let pending: Clause | null = null;
  for (const c of rawClauses) {
    const taskText = stripSafetyFragmentsEn(c.text);
    if (!taskText) continue;
    const hasAction = hasAnyActionEn(taskText);
    const hasDeadline = findDeadlinesEn(c.text).length > 0;
    if (!hasAction && !hasDeadline) {
      if (/allerg|never|do not|don't|must not|prohibit/i.test(c.text)) continue;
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
  for (const c of merged) out.push(...splitMultiActionEn(c));
  return out;
}

export function recomputeConflictsEn(structured: StructuredInstruction): StructuredInstruction {
  const conflicts: SafetyConflict[] = [];
  for (const s of structured.safety) {
    if (s.kind !== "allergy" || !s.allergen) continue;
    const needle = s.allergen.toLowerCase();
    for (const t of structured.tasks) {
      const haystacks = [t.item ?? "", t.title_ko, t.source_clause].map((h) => h.toLowerCase());
      const usesAllergen = haystacks.some((h) => h.includes(needle));
      if (usesAllergen) {
        conflicts.push({
          kind: "safety_conflict",
          allergen: s.allergen,
          task_title: t.title_ko,
          message: `The allergy warning (${s.allergen}) and a task using the same ingredient ‘${t.title_ko}’ both appear in the source. Review the source and resend.`,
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

/** Numbers a fingerprint: digits, English number words before a unit, and clock hours (both AM/PM readings). */
export function extractNumbersEn(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/\d+(?:\.\d+)?/g)) out.add(m[0]);
  const unitSrc = UNIT_KEYS_SRC;
  const re = new RegExp(`(?<![\\w-])(${EN_NUM_RE})\\s*-?\\s*(?:${unitSrc})\\b`, "gi");
  for (const m of text.matchAll(re)) {
    const w = m[1].toLowerCase();
    if (EN_NUM[w] != null) out.add(String(EN_NUM[w]));
  }
  // "6 o'clock" can legitimately be read as 06:00 or 18:00 — accept both hours.
  const clockRe = /\b(\d{1,2})(?::(\d{2}))?\s*(?:o'?clock|am|pm)\b/gi;
  for (const m of text.matchAll(clockRe)) {
    const h = Number(m[1]);
    if (Number.isFinite(h) && h <= 12) {
      out.add(String(h));
      out.add(String(h < 12 ? h + 12 : 0));
    }
  }
  return [...out];
}
