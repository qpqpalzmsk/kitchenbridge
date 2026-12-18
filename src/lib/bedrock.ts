import { UI_TEXT } from "./lexicon";
import type { StructuredInstruction, Translation, WorkerLang } from "./schema";
import { TranslatedSafetySchema, TranslatedStepSchema } from "./schema";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Amazon Bedrock adapter (Amplify Gen 3 first-party integration)
//
// Amplify injects BEDROCK_REGION (always) and BEDROCK_MODEL_ID (when the
// integration was created with --arn). Otherwise set AI_MODEL_ID yourself:
//   aws amplifygen3 integration connect bedrock --name kb_bedrock --app kitchenbridge \
//       --env preview --env production
//   aws amplifygen3 var set AI_MODEL_ID us.amazon.nova-lite-v1:0 -e preview -e production
//
// Every LLM result is untrusted: it is validated with zod, then checked by the
// grounding guard and the deterministic verifier. Any failure → deterministic
// fallback (fail-closed).
// ---------------------------------------------------------------------------

export function bedrockModelId(): string | null {
  return process.env.BEDROCK_MODEL_ID ?? process.env.AI_MODEL_ID ?? null;
}

export function isBedrockEnabled(): boolean {
  return Boolean(process.env.BEDROCK_REGION && bedrockModelId());
}

export interface ConverseResult {
  text: string;
  inputTokens?: number;
  outputTokens?: number;
}

/** Call Bedrock Runtime Converse API with a JSON-only system prompt. Returns null on any failure. */
export async function converseJson(system: string, user: string, maxTokens = 1200): Promise<ConverseResult | null> {
  if (!isBedrockEnabled()) return null;
  try {
    const { BedrockRuntimeClient, ConverseCommand } = await import("@aws-sdk/client-bedrock-runtime");
    const client = new BedrockRuntimeClient({ region: process.env.BEDROCK_REGION });
    const res = await client.send(
      new ConverseCommand({
        modelId: bedrockModelId()!,
        system: [{ text: system }],
        messages: [{ role: "user", content: [{ text: user }] }],
        inferenceConfig: { maxTokens, temperature: 0.1 },
      }),
      { abortSignal: AbortSignal.timeout(25_000) }, // timeout → caller falls back to the deterministic engine
    );
    const text = (res.output?.message?.content ?? [])
      .map((c) => ("text" in c && c.text ? c.text : ""))
      .join("")
      .trim();
    const cleaned = text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/```\s*$/i, "")
      .trim();
    return {
      text: cleaned,
      inputTokens: res.usage?.inputTokens,
      outputTokens: res.usage?.outputTokens,
    };
  } catch (err) {
    console.error("[bedrock] Converse failed:", err instanceof Error ? err.message : String(err));
    return null;
  }
}

export function parseJsonLoose(text: string): unknown | null {
  try {
    return JSON.parse(text);
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        return JSON.parse(m[0]);
      } catch {
        return null;
      }
    }
    return null;
  }
}

export const PARSE_SYSTEM_PROMPT = `You are KitchenBridge, a strict instruction structurer for Korean restaurant kitchens.
Convert the manager's Korean instruction into a JSON object: {"tasks":[{"title_ko","item","action_ko","quantity":{"raw","value","unit"}|null,"deadline":{"raw","time"}|null,"location","note_ko"}]}.
Hard rules:
- NEVER invent ingredients, numbers, units, times or locations that are not literally written in the source text. Copy the exact Korean substring for "raw".
- If a quantity is vague (적당히, 조금, 한 바가지 ...), keep the raw word and set value/unit to null — do NOT guess.
- If a time has no 오전/오후 (e.g. "6시 전"), keep raw and set time to null — do NOT guess.
- Do NOT create tasks for safety warnings (알레르기, 주의, 조심); those are handled separately.
- Output JSON only, no markdown.`;

export async function bedrockParseDraft(sourceText: string): Promise<unknown | null> {
  const res = await converseJson(PARSE_SYSTEM_PROMPT, `한국어 주방 지시:\n${sourceText}`, 1200);
  if (!res) return null;
  return parseJsonLoose(res.text);
}

const BedrockTranslationDraftSchema = z.object({
  headline: z.string(),
  steps: z.array(TranslatedStepSchema),
  safety: z.array(TranslatedSafetySchema),
});
export type BedrockTranslationDraft = z.infer<typeof BedrockTranslationDraftSchema>;

export function translateSystemPrompt(lang: WorkerLang): string {
  const langName = lang === "vi" ? "Vietnamese (Tiếng Việt)" : "Simplified Chinese (简体中文)";
  return `You are KitchenBridge's kitchen interpreter. Translate structured Korean kitchen instructions into ${langName}.
Return JSON only: {"headline": string, "steps":[{"task_id","title","quantity_text","deadline_text","duration_text","location_text","note_text","source_ko"}], "safety":[{"id","kind","badge","text","source_ko"}]}.
Hard rules:
- Keep EVERY number, unit value, clock time and allergen from the input exactly (e.g. 2, 10, 20, 18:00, 땅콩 → translated allergen). Never drop or change a number.
- Use the store glossary terms given in the input.
- Allergy and fire/knife/hot/hygiene warnings must stay explicit and strong (e.g. "tuyệt đối KHÔNG", "绝对禁止").
- Keep "source_ko" as the original Korean clause.
- Output JSON only, no markdown.`;
}

export async function bedrockTranslate(
  structured: StructuredInstruction,
  lang: WorkerLang,
  glossary: Record<string, string> = {},
): Promise<Translation | null> {
  const payload = {
    lang,
    source_text: structured.source_text,
    tasks: structured.tasks.map((t) => ({
      task_id: t.id,
      title_ko: t.title_ko,
      item: t.item,
      action_ko: t.action_ko,
      quantity_ko: t.quantity?.raw ?? null,
      quantity_value: t.quantity?.value ?? null,
      quantity_unit: t.quantity?.unit ?? null,
      normalized: t.quantity?.normalized ?? null,
      deadline_ko: t.deadline?.raw ?? null,
      deadline_time: t.deadline?.time ?? null,
      duration_ko: t.duration_ko,
      location_ko: t.location,
      note_ko: t.note_ko,
      source_clause: t.source_clause,
    })),
    safety: structured.safety.map((s) => ({
      id: s.id,
      kind: s.kind,
      allergen: s.allergen,
      text_ko: s.text_ko,
      detail_ko: s.detail_ko,
    })),
    glossary,
  };
  const res = await converseJson(translateSystemPrompt(lang), JSON.stringify(payload), 1600);
  if (!res) return null;
  const json = parseJsonLoose(res.text);
  const parsed = BedrockTranslationDraftSchema.safeParse(json);
  if (!parsed.success) return null;
  const d = parsed.data;
  if (d.steps.length !== structured.tasks.length) return null;
  return {
    lang,
    headline: d.headline || UI_TEXT[lang].headline,
    steps: d.steps,
    safety: d.safety,
    listen_supported: lang === "zh",
    speaker_note: UI_TEXT[lang].textOnly,
    engine: "bedrock",
  };
}

export async function bedrockTextTranslate(
  text: string,
  from: "ko" | WorkerLang,
  to: "ko" | WorkerLang,
): Promise<string | null> {
  const prompt = `Translate the following ${from} text from a restaurant kitchen (${from === "ko" ? "Korean manager" : from === "vi" ? "Vietnamese worker" : "Chinese worker"}) into ${to}. Keep numbers, units and food names accurate. Reply with the translation text only, no quotes.`;
  const res = await converseJson(prompt, text, 400);
  return res ? res.text.trim() : null;
}
