import {
  bedrockParseDraft,
  bedrockTextTranslate,
  bedrockTranslate,
  isBedrockEnabled,
} from "./bedrock";
import { checkGrounding } from "./guard";
import { ITEM_LEX, translateFreeText } from "./lexicon";
import { parseInstruction, extractNumbers, type ParseOptions } from "./parser";
import { isKoreanText } from "./parser-en";
import { translateInstruction } from "./translate";
import { verifyTranslation } from "./verify";
import type { StructuredInstruction, Translation, WorkerLang } from "./schema";

// ---------------------------------------------------------------------------
// "Smart" AI layer: deterministic engine by default, Amazon Bedrock when
// configured. Every LLM output passes zod + the grounding guard + the
// deterministic verifier; failures fall back to deterministic output.
// ---------------------------------------------------------------------------

export async function parseInstructionSmart(
  sourceText: string,
  unitDict: Parameters<typeof parseInstruction>[1],
  opts?: ParseOptions,
): Promise<StructuredInstruction> {
  const base = parseInstruction(sourceText, unitDict, opts);
  // Non-Korean (English) sources are structured by the deterministic English parser only —
  // the Bedrock parse prompt is Korean-tuned and any drift would surface Korean text in EN mode.
  if (!isKoreanText(sourceText)) return base;
  if (!isBedrockEnabled()) return base;

  const draft = await bedrockParseDraft(sourceText);
  if (!draft) {
    return { ...base, parser_note: "Bedrock 호출 실패 — 규칙 기반 파서로 폴백" };
  }
  const g = checkGrounding(sourceText, draft);
  if (!g.ok || !g.candidate) {
    return {
      ...base,
      parser: "bedrock+guard-fallback",
      parser_note: `Bedrock 초안이 가드에서 차단됨(fail-closed): ${g.violations.map((v) => v.message).join("; ")}`,
    };
  }
  if (g.candidate.tasks.length !== base.tasks.length) {
    return {
      ...base,
      parser: "bedrock+guard-fallback",
      parser_note: "Bedrock 초안의 작업 수가 규칙 파서와 달라 규칙 기반 결과를 유지했습니다.",
    };
  }
  // The LLM draft must line up with the deterministic tasks (same item at the same index)
  // and its titles must be made only of words/numbers that appear in the Korean source.
  const compactSource = sourceText.replace(/\s+/g, "");
  const sourceNumbers = new Set(extractNumbers(sourceText));
  const titleGrounded = (titleKo: string): boolean => {
    const tokens = titleKo.split(/\s+/).map((t) => t.trim()).filter(Boolean);
    if (!tokens.length) return false;
    for (const tok of tokens) {
      const nums = tok.match(/\d+(?:\.\d+)?/g);
      if (nums) {
        for (const n of nums) if (!sourceNumbers.has(n)) return false;
        continue;
      }
      if (tok.length >= 2 && !compactSource.includes(tok)) return false;
    }
    return true;
  };
  const aligned = base.tasks.every((t, i) => {
    const cand = g.candidate!.tasks[i];
    const candItem = (cand.item ?? "").trim();
    const baseItem = (t.item ?? "").trim();
    if (candItem && baseItem && candItem !== baseItem) return false;
    const title = (cand.title_ko ?? "").trim();
    return !title || titleGrounded(title);
  });
  if (!aligned) {
    return {
      ...base,
      parser: "bedrock+guard-fallback",
      parser_note: "Bedrock 초안의 작업 제목이 원문과 어긋나거나 작업 순서가 달라 규칙 기반 결과를 유지했습니다.",
    };
  }
  const tasks = base.tasks.map((t, i) => ({
    ...t,
    title_ko: g.candidate!.tasks[i].title_ko || t.title_ko,
    // note_ko from the LLM is intentionally NOT merged (free-text LLM notes bypass the numeric guard).
    note_ko: t.note_ko,
  }));
  return { ...base, tasks, parser: "bedrock", parser_note: "Bedrock 구조화 + 결정적 가드 통과" };
}

export async function translateSmart(
  structured: StructuredInstruction,
  lang: WorkerLang,
): Promise<Translation> {
  const det = translateInstruction(structured, lang);
  // English-source tasks: deterministic translation only (honest in the AWS trace: engine=deterministic).
  if (!isKoreanText(structured.source_text)) return det;
  if (!isBedrockEnabled()) return det;
  const bed = await bedrockTranslate(structured, lang);
  if (!bed) return det;
  // Safety texts always come from the deterministic translator — an LLM paraphrase
  // could soften a prohibition ("Dùng đậu phộng thoải mái") and is never trusted here.
  const merged: Translation = { ...bed, safety: det.safety };
  const v = verifyTranslation(structured, merged);
  if (!v.ok) return det; // fail-closed: never show an unverified translation
  return merged;
}

// ------------------- worker question / manager answer ---------------------

const QUESTION_LEX: Record<WorkerLang, Record<string, { ko: string; en: string; vi: string; zh: string }>> = {
  vi: {
    "hành tây cắt dày bao nhiêu": {
      ko: "양파를 얼마나 굵게 썰어요?",
      en: "How thick should the onions be sliced?",
      vi: "Hành tây cắt dày bao nhiêu?",
      zh: "洋葱要切多厚？",
    },
    "cắt hành tây dày bao nhiêu": {
      ko: "양파를 얼마나 굵게 썰어요?",
      en: "How thick should the onions be sliced?",
      vi: "Hành tây cắt dày bao nhiêu?",
      zh: "洋葱要切多厚？",
    },
    "tôi có thể rửa tay ở đâu": {
      ko: "손은 어디서 씻어요?",
      en: "Where can I wash my hands?",
      vi: "Tôi có thể rửa tay ở đâu?",
      zh: "洗手在哪里？",
    },
    "bao giờ thì xong": {
      ko: "몇 시까지 끝내야 해요?",
      en: "By what time must it be finished?",
      vi: "Bao giờ thì xong?",
      zh: "几点前要完成？",
    },
    "có được cho thêm đường không": {
      ko: "설탕을 더 넣어도 돼요?",
      en: "Can I add sugar?",
      vi: "Có được cho thêm đường không?",
      zh: "可以加糖吗？",
    },
  },
  zh: {
    "洋葱要切多厚？": {
      ko: "양파를 얼마나 굵게 썰어요?",
      en: "How thick should the onions be sliced?",
      vi: "Hành tây cắt dày bao nhiêu?",
      zh: "洋葱要切多厚？",
    },
    "洗手在哪里？": {
      ko: "손은 어디서 씻어요?",
      en: "Where can I wash my hands?",
      vi: "Tôi có thể rửa tay ở đâu?",
      zh: "洗手在哪里？",
    },
    "几点前要完成？": {
      ko: "몇 시까지 끝내야 해요?",
      en: "By what time must it be finished?",
      vi: "Bao giờ thì xong?",
      zh: "几点前要完成？",
    },
    "可以加糖吗？": {
      ko: "설탕을 더 넣어도 돼요?",
      en: "Can I add sugar?",
      vi: "Có được cho thêm đường không?",
      zh: "可以加糖吗？",
    },
  },
};

const ANSWER_LEX: { ko: string; en: string; vi: string; zh: string }[] = [
  {
    ko: "양파는 5mm 정도로 썰어 주세요",
    en: "Slice the onions about 5 mm thick",
    vi: "Cắt hành tây dày khoảng 5 mm nhé.",
    zh: "请把洋葱切约5毫米厚。",
  },
  {
    ko: "5mm 정도로 썰어 주세요",
    en: "Slice about 5 mm thick",
    vi: "Cắt dày khoảng 5 mm nhé.",
    zh: "请切约5毫米厚。",
  },
  {
    ko: "손은 싱크대 옆 세면대에서 씻어 주세요",
    en: "Wash your hands at the basin next to the sink",
    vi: "Rửa tay ở bồn rửa cạnh bồn rửa bát nhé.",
    zh: "请在水槽旁的洗手池洗手。",
  },
  {
    ko: "18시 전까지 끝내 주세요",
    en: "Finish before 18:00",
    vi: "Xong trước 18:00 nhé.",
    zh: "请在18:00前完成。",
  },
  {
    ko: "설탕은 넣지 마세요",
    en: "Do not add sugar",
    vi: "Không cho đường nhé.",
    zh: "不要放糖。",
  },
  {
    ko: "네, 그렇게 해 주세요",
    en: "Yes, please do that",
    vi: "Vâng, làm như vậy nhé.",
    zh: "好的，请那样做。",
  },
];

export const QUICK_ANSWERS: string[] = [
  "양파는 5mm 정도로 썰어 주세요",
  "손은 싱크대 옆 세면대에서 씻어 주세요",
  "18시 전까지 끝내 주세요",
  "네, 그렇게 해 주세요",
];

const normKey = (s: string) => s.toLowerCase().replace(/[?!.。？！]/g, "").replace(/\s+/g, " ").trim();

type QuestionTarget = "ko" | "en";

/** Worker question (vi/zh) → the chef's reading language ("ko" for Korean-source tasks, "en" for English-source tasks). */
export async function workerQuestionToLang(text: string, lang: WorkerLang, target: QuestionTarget): Promise<string> {
  const key = normKey(text);
  for (const [k, v] of Object.entries(QUESTION_LEX[lang])) {
    if (normKey(k) === key) return target === "en" ? v.en : v.ko;
  }
  if (target === "ko" && isBedrockEnabled()) {
    const tr = await bedrockTextTranslate(text, lang, "ko");
    if (tr) return tr;
  }
  // fallback: reverse token dictionary (vi/zh → ko), unknown words kept as-is
  let out = text;
  for (const [ko, lex] of Object.entries(ITEM_LEX)) {
    const word = lang === "vi" ? lex.vi : lex.zh;
    if (word && word.length >= 2) out = out.split(word).join(ko);
  }
  if (out !== text) return target === "en" ? `[dictionary] ${out}` : `[자동 번역] ${out}`;
  return target === "en" ? `[needs translation — original] ${text}` : `[번역 필요 — 원문] ${text}`;
}

export async function workerQuestionToKo(text: string, lang: WorkerLang): Promise<string> {
  return workerQuestionToLang(text, lang, "ko");
}

export async function koAnswerToWorker(answerKo: string, lang: WorkerLang): Promise<string> {
  const key = normKey(answerKo);
  const hit = ANSWER_LEX.find((a) => normKey(a.ko) === key || normKey(a.en) === key);
  if (hit) return lang === "vi" ? hit.vi : hit.zh;
  if (isBedrockEnabled() && isKoreanText(answerKo)) {
    const tr = await bedrockTextTranslate(answerKo, "ko", lang);
    if (tr) return tr;
  }
  return translateFreeText(answerKo, lang);
}
