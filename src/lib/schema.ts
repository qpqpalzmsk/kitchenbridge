import { z } from "zod";

// ---------------------------------------------------------------------------
// KitchenBridge — shared data model (zod schemas + inferred TypeScript types)
// ---------------------------------------------------------------------------

export const LANGS = ["vi", "zh"] as const;
export const LangSchema = z.enum(LANGS);
export type WorkerLang = z.infer<typeof LangSchema>;
export type UiLang = WorkerLang | "ko";

export const SpanSchema = z.object({ start: z.number(), end: z.number() });

export const QuantitySchema = z.object({
  /** exact substring from the source text, e.g. "두 박스" */
  raw: z.string(),
  /** numeric value parsed from the source (Korean numeral → number) */
  value: z.number().nullable(),
  /** unit token, e.g. "박스" */
  unit: z.string().nullable(),
  /** value supplied by the manager through a clarification (not present in the source) */
  clarified: z.boolean().default(false),
  /** converted with the store unit dictionary, e.g. 2박스 → 20kg */
  normalized: z
    .object({
      value: z.number(),
      unit: z.string(),
      note: z.string(), // "1박스 = 10kg"
    })
    .nullable()
    .default(null),
  span: SpanSchema.optional(),
});
export type Quantity = z.infer<typeof QuantitySchema>;

export const DeadlineSchema = z.object({
  raw: z.string(), // "6시 전"
  hour: z.number().nullable(),
  minute: z.number().default(0),
  /** "18:00" when unambiguous (or after clarification); null while needs_am_pm */
  time: z.string().nullable(),
  needs_am_pm: z.boolean(),
  span: SpanSchema.optional(),
});
export type Deadline = z.infer<typeof DeadlineSchema>;

export const TaskItemSchema = z.object({
  id: z.string(),
  title_ko: z.string(), // "양파 두 박스 썰기"
  item: z.string().nullable(), // "양파"
  action_ko: z.string(), // "썰기"
  action_code: z.string(), // "slice"
  quantity: QuantitySchema.nullable(),
  deadline: DeadlineSchema.nullable(),
  duration_ko: z.string().nullable(), // "30분"
  location: z.string().nullable(), // "냉장고 2층"
  hazard_kinds: z.array(z.string()).default([]),
  note_ko: z.string().nullable(), // clarification / secondary detail
  source_clause: z.string(), // original clause
  span: SpanSchema,
});
export type TaskItem = z.infer<typeof TaskItemSchema>;

export const SafetyKindSchema = z.enum(["allergy", "fire", "knife", "hot", "hygiene", "other"]);
export type SafetyKind = z.infer<typeof SafetyKindSchema>;

export const SafetyItemSchema = z.object({
  id: z.string(),
  kind: SafetyKindSchema,
  allergen: z.string().nullable().default(null),
  text_ko: z.string(), // short badge/title
  detail_ko: z.string(), // sentence around the match
  original: z.string(), // exact substring from the source
  mandatory_readback: z.boolean().default(true),
});
export type SafetyItem = z.infer<typeof SafetyItemSchema>;

export const AmbiguityKindSchema = z.enum(["unit", "time", "vague", "quantity", "safety"]);
export type AmbiguityKind = z.infer<typeof AmbiguityKindSchema>;

export const AmbiguitySchema = z.object({
  id: z.string(),
  kind: AmbiguityKindSchema,
  task_id: z.string().nullable(),
  term: z.string(), // "박스", "6시 전", "적당히"
  item: z.string().nullable().default(null),
  unit: z.string().nullable().default(null),
  base_unit: z.string().nullable().default(null),
  question_ko: z.string(),
  suggestions: z.array(z.string()).default([]),
  resolved: z.boolean().default(false),
  answer: z.string().nullable().default(null),
  resolution_ko: z.string().nullable().default(null),
  resolved_at: z.string().nullable().default(null),
});
export type Ambiguity = z.infer<typeof AmbiguitySchema>;

export const GroundingViolationSchema = z.object({
  field: z.string(),
  value: z.string(),
  message: z.string(),
});
export type GroundingViolation = z.infer<typeof GroundingViolationSchema>;

export const SafetyConflictSchema = z.object({
  kind: z.literal("safety_conflict"),
  allergen: z.string(),
  task_title: z.string(),
  message: z.string(),
});
export type SafetyConflict = z.infer<typeof SafetyConflictSchema>;

export const StructuredInstructionSchema = z.object({
  source_text: z.string(),
  tasks: z.array(TaskItemSchema),
  safety: z.array(SafetyItemSchema),
  ambiguities: z.array(AmbiguitySchema),
  safety_conflicts: z.array(SafetyConflictSchema).default([]),
  grounding: z.object({
    numbers_in_source: z.array(z.string()),
    violations: z.array(GroundingViolationSchema),
  }),
  parser: z.enum(["deterministic", "bedrock", "bedrock+guard-fallback"]).default("deterministic"),
  parser_note: z.string().nullable().default(null),
});
export type StructuredInstruction = z.infer<typeof StructuredInstructionSchema>;

// ------------------------------ translations ------------------------------

export const TranslatedStepSchema = z.object({
  task_id: z.string(),
  title: z.string(),
  quantity_text: z.string().nullable(),
  deadline_text: z.string().nullable(),
  duration_text: z.string().nullable(),
  location_text: z.string().nullable(),
  note_text: z.string().nullable(),
  source_ko: z.string(),
});
export type TranslatedStep = z.infer<typeof TranslatedStepSchema>;

export const TranslatedSafetySchema = z.object({
  id: z.string(),
  kind: SafetyKindSchema,
  badge: z.string(),
  text: z.string(),
  source_ko: z.string(),
});
export type TranslatedSafety = z.infer<typeof TranslatedSafetySchema>;

export const TranslationSchema = z.object({
  lang: LangSchema,
  headline: z.string(),
  steps: z.array(TranslatedStepSchema),
  safety: z.array(TranslatedSafetySchema),
  /** Amazon Polly supports Mandarin Chinese (cmn-CN) but NOT Vietnamese. */
  listen_supported: z.boolean(),
  speaker_note: z.string(),
  engine: z.enum(["deterministic", "bedrock"]).default("deterministic"),
});
export type Translation = z.infer<typeof TranslationSchema>;

export const VerifyCheckSchema = z.object({
  item: z.string(),
  expected: z.string(),
  found: z.string(),
  ok: z.boolean(),
});
export type VerifyCheck = z.infer<typeof VerifyCheckSchema>;

export const VerifyResultSchema = z.object({
  lang: LangSchema,
  ok: z.boolean(),
  checked: z.array(VerifyCheckSchema),
  issues: z.array(z.string()),
});
export type VerifyResult = z.infer<typeof VerifyResultSchema>;

export const ReadbackOptionSchema = z.object({ id: z.string(), label: z.string() });
export const ReadbackQuestionSchema = z.object({
  id: z.string(),
  fact: z.enum(["quantity", "deadline", "safety", "action", "location"]),
  is_safety: z.boolean().default(false),
  prompt: z.string(),
  prompt_ko: z.string(),
  options: z.array(ReadbackOptionSchema),
  /** SERVER-ONLY answer key — never sent to a client (see public.ts). */
  correct: z.string(),
  /** SERVER-ONLY re-explanation shown only after a wrong answer (returned in corrections). */
  explain: z.string(),
  explain_ko: z.string(),
  source_ko: z.string(),
});
export type ReadbackQuestion = z.infer<typeof ReadbackQuestionSchema>;

/** What the browser is allowed to see for a read-back question: no answer key, no explanation. */
export type PublicReadbackQuestion = Omit<ReadbackQuestion, "correct" | "explain" | "explain_ko">;
export const ReadbackQuestionPublicSchema = ReadbackQuestionSchema.omit({ correct: true, explain: true, explain_ko: true });

export const ConfirmationSchema = z.object({
  id: z.string(),
  /** Device/worker identifier (localStorage per language in the demo; signed-in member in production). */
  worker_id: z.string().default(""),
  member_name: z.string(),
  lang: LangSchema,
  /** true when the server picked answers for the /demo scripted walkthrough (badge: 데모 자동). */
  auto: z.boolean().default(false),
  answers: z.array(
    z.object({
      question_id: z.string(),
      option_id: z.string(),
      correct: z.boolean(),
    }),
  ),
  passed: z.boolean(),
  wrong_count: z.number(),
  attempt: z.number(),
  created_at: z.string(),
});
export type Confirmation = z.infer<typeof ConfirmationSchema>;

export const QuestionSchema = z.object({
  id: z.string(),
  worker_id: z.string().default(""),
  member_name: z.string(),
  lang: LangSchema,
  text_orig: z.string(),
  text_ko: z.string(),
  answer_ko: z.string().nullable().default(null),
  answer_translated: z.string().nullable().default(null),
  status: z.enum(["open", "answered"]).default("open"),
  created_at: z.string(),
  answered_at: z.string().nullable().default(null),
});
export type Question = z.infer<typeof QuestionSchema>;

export const GateReasonSchema = z.object({ code: z.string(), text: z.string() });
export type GateReason = z.infer<typeof GateReasonSchema>;
export const GateSchema = z.object({
  can_send: z.boolean(),
  reasons: z.array(GateReasonSchema),
});
export type Gate = z.infer<typeof GateSchema>;

export const TaskStatusSchema = z.enum([
  "needs_clarification",
  "blocked",
  "ready",
  "sent",
  "understood",
  "completed",
]);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const AuditEntrySchema = z.object({
  at: z.string(),
  event: z.string(),
  detail: z.string().optional(),
});

/** One checklist tick: who checked the item and when. */
export const CheckMarkSchema = z.object({
  worker_id: z.string().default(""),
  at: z.string(),
});
export type CheckMark = z.infer<typeof CheckMarkSchema>;

export const TaskRecordSchema = z.object({
  id: z.string(),
  scenario_key: z.string().nullable().default(null),
  scenario_title: z.string().nullable().default(null),
  /** true only for tasks created by the server seed (buildSeedState) — required for demo auto-grading. */
  seeded: z.boolean().default(false),
  created_at: z.string(),
  updated_at: z.string(),
  source_text: z.string(),
  structured: StructuredInstructionSchema,
  translations: z
    .object({ vi: TranslationSchema, zh: TranslationSchema })
    .nullable()
    .default(null),
  verification: z
    .object({ vi: VerifyResultSchema, zh: VerifyResultSchema })
    .nullable()
    .default(null),
  readback: z
    .object({ vi: z.array(ReadbackQuestionSchema), zh: z.array(ReadbackQuestionSchema) })
    .nullable()
    .default(null),
  ack: z.object({ safety_reviewed: z.boolean() }).default({ safety_reviewed: false }),
  status: TaskStatusSchema,
  sent_at: z.string().nullable().default(null),
  understood_at: z.string().nullable().default(null),
  completed_at: z.string().nullable().default(null),
  confirmations: z.array(ConfirmationSchema).default([]),
  questions: z.array(QuestionSchema).default([]),
  /** taskItemId → { worker_id, at } — one tick per item, recording who completed it and when. */
  checks: z.record(z.string(), CheckMarkSchema).default({}),
  gate: GateSchema,
  audit: z.array(AuditEntrySchema).default([]),
});
export type TaskRecord = z.infer<typeof TaskRecordSchema>;

/** Task shape exposed to the browser: read-back answer keys and explanations are stripped. */
export type PublicTaskRecord = Omit<TaskRecord, "readback"> & {
  readback: { vi: PublicReadbackQuestion[]; zh: PublicReadbackQuestion[] } | null;
};

export const UnitDictEntrySchema = z.object({
  id: z.string(),
  term: z.string(),
  applies_to: z.string(),
  per_unit: z.number(),
  base_unit: z.string(),
  label: z.string(),
  updated_at: z.string(),
});
export type UnitDictEntry = z.infer<typeof UnitDictEntrySchema>;

export const StoreProfileSchema = z.object({
  id: z.string(),
  name: z.string(),
  demo: z.boolean().default(true),
});
export type StoreProfile = z.infer<typeof StoreProfileSchema>;

export const STATE_VERSION = 2;
export const AppStateSchema = z.object({
  version: z.number().default(STATE_VERSION),
  store: StoreProfileSchema,
  unit_dict: z.array(UnitDictEntrySchema),
  tasks: z.array(TaskRecordSchema),
  initialized_at: z.string(),
  reset_count: z.number().default(0),
});
export type AppState = z.infer<typeof AppStateSchema>;
export type PublicAppState = Omit<AppState, "tasks"> & { tasks: PublicTaskRecord[] };

// -------------------- LLM candidate (untrusted) schema --------------------

export const CandidateQuantitySchema = z.object({
  raw: z.string().nullable().optional(),
  value: z.number().nullable().optional(),
  unit: z.string().nullable().optional(),
});
export const CandidateTaskSchema = z.object({
  title_ko: z.string(),
  item: z.string().nullable().optional(),
  action_ko: z.string().optional(),
  quantity: CandidateQuantitySchema.nullable().optional(),
  deadline: z
    .object({
      raw: z.string().nullable().optional(),
      time: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  location: z.string().nullable().optional(),
  note_ko: z.string().nullable().optional(),
});
export const CandidateInstructionSchema = z.object({
  tasks: z.array(CandidateTaskSchema),
});
export type CandidateInstruction = z.infer<typeof CandidateInstructionSchema>;
