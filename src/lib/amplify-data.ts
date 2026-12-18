import type { AppState, TaskRecord, UnitDictEntry } from "./schema";

// ---------------------------------------------------------------------------
// Amplify Gen 3 Data API adapter (PostgREST-compatible, RLS-protected)
//
// Enabled with:
//   DATA_BACKEND=amplify
//   AMPLIFY_BACKEND_URL=...                   (injected by `aws amplifygen3 deploy`)
//   AMPLIFY_BACKEND_PUBLISHABLE_KEY=...       (injected by `aws amplifygen3 deploy`)
//   KB_ACCESS_TOKEN=<signed-in manager JWT>   (optional; RLS needs `authenticated`)
//
// Tables (see migrations/20261218114000_init_kitchenbridge.sql):
//   stores, members, tasks, task_translations, confirmations, questions,
//   unit_dicts, audits
// The TaskRecord is stored as:
//   tasks.structured          → { instruction, meta }  (structured instruction + record meta)
//   task_translations(lang)   → translation steps/safety + readback JSON + verified
//   confirmations / questions → one row per confirmation / question
// ---------------------------------------------------------------------------

export function isAmplifyDataEnabled(): boolean {
  return (
    process.env.DATA_BACKEND === "amplify" &&
    Boolean(process.env.AMPLIFY_BACKEND_URL) &&
    Boolean(process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY)
  );
}

interface RestInit {
  method?: string;
  body?: unknown;
  prefer?: string;
}

async function rest<T>(path: string, init?: RestInit): Promise<T> {
  const base = process.env.AMPLIFY_BACKEND_URL!.replace(/\/$/, "");
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!;
  const token = process.env.KB_ACCESS_TOKEN;
  const headers: Record<string, string> = { apikey: key, Accept: "application/json" };
  if (init?.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init?.prefer) headers.Prefer = init.prefer;

  const res = await fetch(`${base}/rest/${path}`, {
    method: init?.method ?? "GET",
    headers,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error(
      `Amplify Data API ${res.status} on ${path}: ${typeof data === "string" ? data : JSON.stringify(data)}`,
    );
  }
  return data as T;
}

/** Health ping that actually queries the database (keeps an Amplify Basic backend from pausing after 7 days). */
export async function amplifyHealthPing(): Promise<{ ok: boolean; detail: string }> {
  try {
    await rest<unknown[]>("stores?select=id&limit=1");
    return { ok: true, detail: "Data API query ok (stores)" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const hint = process.env.KB_ACCESS_TOKEN
      ? ""
      : " — RLS allows only store members; set KB_ACCESS_TOKEN (signed-in member JWT) so the ping counts as backend usage";
    return { ok: false, detail: msg + hint };
  }
}

interface TaskRow {
  id: string;
  store_id: string;
  source_text: string;
  source_lang: string;
  structured: {
    instruction: TaskRecord["structured"];
    meta: Pick<
      TaskRecord,
      | "ack"
      | "checks"
      | "verification"
      | "gate"
      | "scenario_title"
      | "audit"
      | "sent_at"
      | "understood_at"
      | "completed_at"
    >;
  };
  status: TaskRecord["status"];
  scenario_key: string | null;
  created_at: string;
  updated_at: string;
}

interface TranslationRow {
  task_id: string;
  lang: "vi" | "zh";
  title: string;
  steps: TaskRecord["structured"]["tasks"] | unknown;
  safety: unknown;
  readback: unknown;
  verified: boolean;
  engine: string;
}

interface ConfirmationRow {
  id: string;
  task_id: string;
  member_name: string;
  lang: "vi" | "zh";
  answers: unknown;
  passed: boolean;
  wrong_count: number;
  attempt: number;
  created_at: string;
}

interface QuestionRow {
  id: string;
  task_id: string;
  member_name: string;
  lang: "vi" | "zh";
  text_orig: string;
  text_ko: string;
  answer_ko: string | null;
  answer_translated: string | null;
  status: "open" | "answered";
  created_at: string;
  answered_at: string | null;
}

interface UnitDictRow {
  store_id: string;
  term: string;
  applies_to: string;
  per_unit: number;
  base_unit: string;
  updated_by: string | null;
  updated_at: string;
}

interface StoreRow {
  id: string;
  name: string;
  default_worker_lang: string;
}

/** Load the whole app state from the Amplify backend tables. */
export async function amplifyLoadState(resetCount = 0): Promise<AppState> {
  let storeId = process.env.KITCHENBRIDGE_STORE_ID ?? "";
  let storeRow: StoreRow | null = null;

  if (storeId) {
    const rows = await rest<StoreRow[]>(`stores?select=*&id=eq.${encodeURIComponent(storeId)}&limit=1`);
    storeRow = rows[0] ?? null;
  } else {
    const rows = await rest<StoreRow[]>("stores?select=*&order=created_at.asc&limit=1");
    storeRow = rows[0] ?? null;
    if (storeRow) storeId = storeRow.id;
  }
  if (!storeRow) {
    const created = await rest<StoreRow[]>("stores", {
      method: "POST",
      body: { name: "KitchenBridge Store", default_worker_lang: "vi" },
      prefer: "return=representation",
    });
    storeRow = created[0];
    storeId = storeRow.id;
  }

  const taskRows = await rest<TaskRow[]>(`tasks?select=*&store_id=eq.${storeId}&order=created_at.asc`);
  const taskIds = taskRows.length ? taskRows.map((t) => t.id).join(",") : "00000000-0000-0000-0000-000000000000";
  const [translationRows, confirmationRows, questionRows, unitRows] = await Promise.all([
    rest<TranslationRow[]>(`task_translations?select=*&task_id=in.(${taskIds})`),
    rest<ConfirmationRow[]>(`confirmations?select=*&task_id=in.(${taskIds})&order=created_at.asc`),
    rest<QuestionRow[]>(`questions?select=*&task_id=in.(${taskIds})&order=created_at.asc`),
    rest<UnitDictRow[]>(`unit_dicts?select=*&store_id=eq.${storeId}`),
  ]);

  const unit_dict: UnitDictEntry[] = unitRows.map((u) => ({
    id: `unit-${u.term}-${u.applies_to}`,
    term: u.term,
    applies_to: u.applies_to,
    per_unit: Number(u.per_unit),
    base_unit: u.base_unit,
    label: `1${u.term} = ${Number(u.per_unit)}${u.base_unit}${u.applies_to !== "*" ? ` (${u.applies_to})` : ""}`,
    updated_at: u.updated_at,
  }));

  const tasks: TaskRecord[] = taskRows.map((row) => {
    const translations = translationRows.filter((t) => t.task_id === row.id);
    const viRow = translations.find((t) => t.lang === "vi");
    const zhRow = translations.find((t) => t.lang === "zh");
    const instruction = row.structured?.instruction;
    const meta = row.structured?.meta;
    const buildTranslation = (t: TranslationRow | undefined): TaskRecord["translations"] extends null ? never : NonNullable<TaskRecord["translations"]>["vi"] | null => {
      if (!t) return null;
      return {
        lang: t.lang,
        headline: t.title,
        steps: t.steps as NonNullable<TaskRecord["translations"]>["vi"]["steps"],
        safety: t.safety as NonNullable<TaskRecord["translations"]>["vi"]["safety"],
        listen_supported: t.lang === "zh",
        speaker_note: "",
        engine: t.engine === "bedrock" ? "bedrock" : "deterministic",
      };
    };
    const viTr = buildTranslation(viRow);
    const zhTr = buildTranslation(zhRow);
    const readback =
      viRow?.readback && zhRow?.readback
        ? {
            vi: viRow.readback as NonNullable<TaskRecord["readback"]>["vi"],
            zh: zhRow.readback as NonNullable<TaskRecord["readback"]>["zh"],
          }
        : null;

    return {
      id: row.id,
      scenario_key: row.scenario_key,
      scenario_title: meta?.scenario_title ?? null,
      created_at: row.created_at,
      updated_at: row.updated_at,
      source_text: row.source_text,
      structured: instruction,
      translations: viTr && zhTr ? { vi: viTr, zh: zhTr } : null,
      verification: meta?.verification ?? null,
      readback,
      ack: meta?.ack ?? { safety_reviewed: false },
      status: row.status,
      sent_at: meta?.sent_at ?? null,
      understood_at: meta?.understood_at ?? null,
      completed_at: meta?.completed_at ?? null,
      confirmations: confirmationRows
        .filter((c) => c.task_id === row.id)
        .map((c) => ({
          id: c.id,
          member_name: c.member_name,
          lang: c.lang,
          answers: c.answers as NonNullable<TaskRecord["confirmations"]>[number]["answers"],
          passed: c.passed,
          wrong_count: c.wrong_count,
          attempt: c.attempt,
          created_at: c.created_at,
        })),
      questions: questionRows
        .filter((q) => q.task_id === row.id)
        .map((q) => ({
          id: q.id,
          member_name: q.member_name,
          lang: q.lang,
          text_orig: q.text_orig,
          text_ko: q.text_ko,
          answer_ko: q.answer_ko,
          answer_translated: q.answer_translated,
          status: q.status,
          created_at: q.created_at,
          answered_at: q.answered_at,
        })),
      checks: meta?.checks ?? {},
      gate: meta?.gate ?? { can_send: false, reasons: [] },
      audit: meta?.audit ?? [],
    };
  });

  return {
    version: 1,
    store: { id: storeId, name: storeRow.name, demo: false },
    unit_dict,
    tasks,
    initialized_at: new Date().toISOString(),
    reset_count: resetCount,
  };
}

/** Write the app state through to the Amplify backend tables (idempotent upserts). */
export async function amplifySaveState(state: AppState): Promise<void> {
  const storeId = state.store.id;
  const merge = (onConflict: string) =>
    `resolution=merge-duplicates,return=minimal&on_conflict=${encodeURIComponent(onConflict)}`;

  if (state.unit_dict.length) {
    await rest("unit_dicts?select=id", {
      method: "POST",
      prefer: merge("store_id,term,applies_to"),
      body: state.unit_dict.map((u) => ({
        store_id: storeId,
        term: u.term,
        applies_to: u.applies_to,
        per_unit: u.per_unit,
        base_unit: u.base_unit,
        updated_at: u.updated_at,
      })),
    });
  }

  for (const t of state.tasks) {
    await rest("tasks", {
      method: "POST",
      prefer: merge("id"),
      body: {
        id: t.id,
        store_id: storeId,
        source_text: t.source_text,
        source_lang: "ko",
        status: t.status,
        scenario_key: t.scenario_key,
        structured: {
          instruction: t.structured,
          meta: {
            ack: t.ack,
            checks: t.checks,
            verification: t.verification,
            gate: t.gate,
            scenario_title: t.scenario_title,
            audit: t.audit,
            sent_at: t.sent_at,
            understood_at: t.understood_at,
            completed_at: t.completed_at,
          },
        },
        created_at: t.created_at,
        updated_at: t.updated_at,
      },
    });

    if (t.translations && t.readback) {
      for (const lang of ["vi", "zh"] as const) {
        const tr = t.translations[lang];
        await rest("task_translations", {
          method: "POST",
          prefer: merge("task_id,lang"),
          body: {
            task_id: t.id,
            lang,
            title: tr.headline,
            steps: tr.steps,
            safety: tr.safety,
            readback: t.readback[lang],
            verified: t.verification?.[lang]?.ok ?? false,
            engine: tr.engine,
          },
        });
      }
    }

    for (const c of t.confirmations) {
      await rest("confirmations", {
        method: "POST",
        // confirmations is append-only (SELECT + INSERT grants only): ignore duplicates instead of upserting.
        prefer: "resolution=ignore-duplicates,return=minimal",
        body: {
          id: c.id,
          task_id: t.id,
          member_name: c.member_name,
          lang: c.lang,
          answers: c.answers,
          passed: c.passed,
          wrong_count: c.wrong_count,
          attempt: c.attempt,
          created_at: c.created_at,
        },
      });
    }

    for (const q of t.questions) {
      await rest("questions", {
        method: "POST",
        prefer: merge("id"),
        body: {
          id: q.id,
          task_id: t.id,
          member_name: q.member_name,
          lang: q.lang,
          text_orig: q.text_orig,
          text_ko: q.text_ko,
          answer_ko: q.answer_ko,
          answer_translated: q.answer_translated,
          status: q.status,
          created_at: q.created_at,
          answered_at: q.answered_at,
        },
      });
    }
  }
}
