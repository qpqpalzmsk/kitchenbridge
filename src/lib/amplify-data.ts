import { createHash, createHmac } from "node:crypto";
import { buildSeedState } from "./seed";
import { isKoreanText } from "./parser-en";
import type { SourceLang } from "./demo-data";
import {
  STATE_VERSION,
  type AppState,
  type CheckMark,
  type ReadbackQuestion,
  type TaskRecord,
  type UnitDictEntry,
  type WorkerLang,
} from "./schema";

// ---------------------------------------------------------------------------
// Amplify Gen 3 Data API adapter (PostgREST-compatible, RLS-protected)
//
// Enabled with:
//   DATA_BACKEND=amplify
//   AMPLIFY_BACKEND_URL=...                   (injected by `aws amplifygen3 deploy`)
//   AMPLIFY_BACKEND_PUBLISHABLE_KEY=...       (injected by `aws amplifygen3 deploy`)
//   KB_ACCESS_TOKEN=<signed-in member JWT>    (optional — `authenticated` role, RLS applies; 15-min JWT)
//   (no KB_ACCESS_TOKEN)                      → SigV4 `service_role` signed with the ambient AWS
//                                               credential chain (deployed Amplify environment role, or
//                                               local AWS credentials). Server-side only; bypasses RLS.
//                                               This is the durable mode for the hosted demo.
//   KITCHENBRIDGE_STORE_ID=<store uuid>       (optional; first store otherwise)
//
// Round-2 hardening (migration 20261218233000):
//   * tasks.structured keeps ONLY { instruction }; worker progress lives in tasks.meta
//   * workers cannot UPDATE tasks / INSERT confirmations (manager-token server grades)
//   * checklist ticks live in task_checks (one row per task item: who + when)
//   * read-back answer keys live in task_readback_keys (manager-only RLS) — the
//     questions stored in task_translations.readback carry no `correct` / `explain`
//   * bootstrap_store() RPC creates store + manager member atomically
//
// Read paths are READ-ONLY: a GET never creates a store, a member or seed data.
// The seed is written only by an explicit POST (/api/demo/reset, /api/bootstrap
// or `npm run bootstrap:amplify`).
// ---------------------------------------------------------------------------

export function isAmplifyDataEnabled(): boolean {
  return (
    process.env.DATA_BACKEND === "amplify" &&
    Boolean(process.env.AMPLIFY_BACKEND_URL) &&
    Boolean(process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY)
  );
}

export class AmplifyConfigError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "AmplifyConfigError";
    this.code = code;
  }
}

/** The signed-in member's JWT, when one is configured. A user JWT lasts 15 minutes. */
function accessToken(): string | null {
  return process.env.KB_ACCESS_TOKEN?.trim() || null;
}

/** `jwt` = KB_ACCESS_TOKEN (RLS `authenticated`); `sigv4` = server-side service_role signature. */
export function amplifyAuthMode(): "jwt" | "sigv4" {
  return accessToken() ? "jwt" : "sigv4";
}

// Both auth modes are valid now; kept so existing call sites keep working.
function assertToken(): string | null {
  return accessToken();
}

// ---------------------------------------------------------------------------
// SigV4 signing for the Data API (`service_role`) — mirrors the official
// @aws-amplifygen3/auth-js sigV4Scheme: signing name `amplifygen3`, region
// from a region label in the host or AWS_REGION / AWS_DEFAULT_REGION / BEDROCK_REGION.
// Server-side only: never import or call this from browser code.
// ---------------------------------------------------------------------------
class NodeSha256 {
  private readonly h: ReturnType<typeof createHash> | ReturnType<typeof createHmac>;
  constructor(secret?: string | Uint8Array) {
    this.h = secret !== undefined ? createHmac("sha256", secret) : createHash("sha256");
  }
  update(data: string | Uint8Array): this {
    this.h.update(data);
    return this;
  }
  async digest(): Promise<Uint8Array> {
    return new Uint8Array(this.h.digest());
  }
}

const REGION_LABEL = /^[a-z]{2,4}(?:-[a-z]+)?-(?:north|south|east|west|central|northeast|northwest|southeast|southwest)-\d{1,2}$/;

function resolveSigningRegion(hostname: string): string {
  const fromHost = hostname.toLowerCase().split(".").reverse().find((l) => REGION_LABEL.test(l));
  return fromHost || process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || process.env.BEDROCK_REGION || "ap-southeast-2";
}

function queryFromRawSearch(search: string): Record<string, string | string[]> {
  const query: Record<string, string | string[]> = {};
  const raw = search.startsWith("?") ? search.slice(1) : search;
  if (!raw) return query;
  const decode = (s: string) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  };
  for (const pair of raw.split("&")) {
    if (!pair) continue;
    const eq = pair.indexOf("=");
    const name = decode(eq === -1 ? pair : pair.slice(0, eq));
    const value = decode(eq === -1 ? "" : pair.slice(eq + 1));
    const existing = query[name];
    if (existing === undefined) query[name] = value;
    else if (Array.isArray(existing)) existing.push(value);
    else query[name] = [existing, value];
  }
  return query;
}

async function sigV4Fetch(
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
): Promise<Response> {
  const [{ SignatureV4 }, { defaultProvider }] = await Promise.all([
    import("@smithy/signature-v4"),
    import("@aws-sdk/credential-provider-node"),
  ]);
  const u = new URL(url);
  const signer = new SignatureV4({
    credentials: defaultProvider(),
    region: resolveSigningRegion(u.hostname),
    service: "amplifygen3",
    sha256: NodeSha256 as never,
    uriEscapePath: false,
  });
  const headers: Record<string, string> = { host: u.host };
  for (const [k, v] of Object.entries(init.headers)) {
    if (k.toLowerCase() === "apikey") continue; // a SigV4 service_role call needs no publishable key
    headers[k.toLowerCase()] = v;
  }
  const signed = await signer.sign({
    method: init.method,
    protocol: u.protocol,
    hostname: u.hostname,
    port: u.port ? Number(u.port) : undefined,
    path: u.pathname,
    query: queryFromRawSearch(u.search),
    headers,
    body: init.body,
  });
  const outHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(signed.headers)) {
    if (k.toLowerCase() === "host") continue;
    outHeaders[k] = String(v);
  }
  return fetch(u.href, { method: init.method, headers: outHeaders, body: init.body, cache: "no-store" });
}

/** Read the `sub` claim of the JWT (public part, no verification — the API verifies it). */
export function jwtSubject(token: string): string | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const json = Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const claims = JSON.parse(json) as { sub?: unknown };
    return typeof claims.sub === "string" ? claims.sub : null;
  } catch {
    return null;
  }
}

interface RestInit {
  method?: string;
  body?: unknown;
  prefer?: string;
}

async function rest<T>(path: string, init?: RestInit): Promise<T> {
  const token = accessToken();
  const base = process.env.AMPLIFY_BACKEND_URL!.replace(/\/$/, "");
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!;
  const method = init?.method ?? "GET";
  const body = init?.body !== undefined ? JSON.stringify(init.body) : undefined;
  const headers: Record<string, string> = {
    apikey: key,
    Accept: "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init?.body !== undefined) headers["Content-Type"] = "application/json";
  if (init?.prefer) headers.Prefer = init.prefer;

  const url = `${base}/rest/${path}`;
  const res = token
    ? await fetch(url, { method, headers, body, cache: "no-store" })
    : await sigV4Fetch(url, { method, headers, body });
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

// ---------------------------------------------------------------------------
// Row shapes
// ---------------------------------------------------------------------------

interface StoreRow {
  id: string;
  name: string;
  default_worker_lang: string;
  created_by?: string;
}

interface TaskRow {
  id: string;
  store_id: string;
  source_text: string;
  source_lang: string;
  structured: { instruction?: TaskRecord["structured"] } & Partial<TaskRecord["structured"]>;
  meta: TaskMeta | null;
  status: TaskRecord["status"];
  scenario_key: string | null;
  created_at: string;
  updated_at: string;
}

interface TaskMeta {
  ack?: TaskRecord["ack"];
  verification?: TaskRecord["verification"];
  gate?: TaskRecord["gate"];
  scenario_title?: string | null;
  audit?: TaskRecord["audit"];
  sent_at?: string | null;
  understood_at?: string | null;
  completed_at?: string | null;
  seeded?: boolean;
}

interface PublicReadback {
  id: string;
  fact: ReadbackQuestion["fact"];
  is_safety: boolean;
  prompt: string;
  prompt_ko: string;
  options: ReadbackQuestion["options"];
  source_ko: string;
}

interface TranslationRow {
  task_id: string;
  lang: WorkerLang;
  title: string;
  steps: NonNullable<TaskRecord["translations"]>["vi"]["steps"] | unknown;
  safety: unknown;
  readback: PublicReadback[] | unknown;
  verified: boolean;
  engine: string;
}

interface ReadbackKeyRow {
  task_id: string;
  lang: WorkerLang;
  keys: Record<string, { correct: string; explain: string; explain_ko: string }> | null;
}

interface ConfirmationRow {
  id: string;
  task_id: string;
  worker_id?: string | null;
  member_name: string;
  lang: WorkerLang;
  auto?: boolean | null;
  answers: unknown;
  passed: boolean;
  wrong_count: number;
  attempt: number;
  created_at: string;
}

interface QuestionRow {
  id: string;
  task_id: string;
  worker_id?: string | null;
  member_name: string;
  lang: WorkerLang;
  text_orig: string;
  text_ko: string;
  answer_ko: string | null;
  answer_translated: string | null;
  status: "open" | "answered";
  created_at: string;
  answered_at: string | null;
}

interface CheckRow {
  task_id: string;
  task_item_id: string;
  worker_id: string;
  checked_at: string;
}

interface UnitDictRow {
  store_id: string;
  term: string;
  applies_to: string;
  per_unit: number;
  base_unit: string;
  updated_at: string;
}

// ---------------------------------------------------------------------------
// Read-only health ping — SELECTs only, never creates or writes rows.
// ---------------------------------------------------------------------------

export interface AmplifyPing {
  ok: boolean;
  detail: string;
  bootstrap: { stores: number; members: number; tasks: number; ready: boolean } | null;
}

export async function amplifyHealthPing(): Promise<AmplifyPing> {
  try {
    assertToken();
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err), bootstrap: null };
  }
  try {
    const [stores, members, tasks] = await Promise.all([
      rest<{ id: string }[]>("stores?select=id&limit=50"),
      rest<{ id: string }[]>("members?select=id&limit=50"),
      rest<{ id: string }[]>("tasks?select=id&limit=200"),
    ]);
    const ready = stores.length > 0 && members.length > 0;
    return {
      ok: true,
      detail: `Data API query ok — stores=${stores.length} members=${members.length} tasks=${tasks.length}`,
      bootstrap: { stores: stores.length, members: members.length, tasks: tasks.length, ready },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, detail: msg, bootstrap: null };
  }
}

// ---------------------------------------------------------------------------
// Read-only state load (GET never writes)
// ---------------------------------------------------------------------------

function emptyAmplifyState(): AppState {
  return {
    version: STATE_VERSION,
    store: { id: "", name: "KitchenBridge (not bootstrapped)", demo: true },
    unit_dict: [],
    tasks: [],
    initialized_at: new Date().toISOString(),
    reset_count: 0,
  };
}

async function findStoreRow(): Promise<StoreRow | null> {
  const configured = process.env.KITCHENBRIDGE_STORE_ID?.trim();
  if (configured) {
    const rows = await rest<StoreRow[]>(`stores?select=*&id=eq.${encodeURIComponent(configured)}&limit=1`);
    return rows[0] ?? null;
  }
  const rows = await rest<StoreRow[]>("stores?select=*&order=created_at.asc&limit=1");
  return rows[0] ?? null;
}

export async function amplifyLoadState(): Promise<AppState> {
  assertToken();
  let storeRow: StoreRow | null;
  try {
    storeRow = await findStoreRow();
  } catch (err) {
    throw new AmplifyConfigError(
      "amplify_load_failed",
      `Could not read the Amplify store (check the token / migration): ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (!storeRow) return emptyAmplifyState();
  const storeId = storeRow.id;

  const taskRows = await rest<TaskRow[]>(`tasks?select=*&store_id=eq.${storeId}&order=created_at.asc`);
  const taskIds = taskRows.length ? taskRows.map((t) => t.id).join(",") : "00000000-0000-0000-0000-000000000000";
  const [translationRows, keyRows, confirmationRows, questionRows, unitRows, checkRows] = await Promise.all([
    rest<TranslationRow[]>(`task_translations?select=*&task_id=in.(${taskIds})`),
    rest<ReadbackKeyRow[]>(`task_readback_keys?select=*&task_id=in.(${taskIds})`),
    rest<ConfirmationRow[]>(`confirmations?select=*&task_id=in.(${taskIds})&order=created_at.asc`),
    rest<QuestionRow[]>(`questions?select=*&task_id=in.(${taskIds})&order=created_at.asc`),
    rest<UnitDictRow[]>(`unit_dicts?select=*&store_id=eq.${storeId}`),
    rest<CheckRow[]>(`task_checks?select=*&task_id=in.(${taskIds})`),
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
    const instruction = row.structured?.instruction ?? (row.structured as TaskRecord["structured"]);
    const legacyMeta = (row.structured as { meta?: TaskMeta } | undefined)?.meta;
    const meta: TaskMeta = row.meta && Object.keys(row.meta).length ? row.meta : legacyMeta ?? {};

    const buildTranslation = (
      t: TranslationRow | undefined,
    ): NonNullable<TaskRecord["translations"]>["vi"] | null => {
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

    const mergeReadback = (t: TranslationRow | undefined): ReadbackQuestion[] | null => {
      if (!t || !Array.isArray(t.readback)) return null;
      const keyRow = keyRows.find((k) => k.task_id === row.id && k.lang === t.lang);
      if (!keyRow?.keys) return null;
      const merged: ReadbackQuestion[] = [];
      for (const q of t.readback as PublicReadback[]) {
        const k = keyRow.keys[q.id];
        if (!k) return null;
        merged.push({ ...q, correct: k.correct, explain: k.explain, explain_ko: k.explain_ko });
      }
      return merged;
    };
    const viRb = mergeReadback(viRow);
    const zhRb = mergeReadback(zhRow);

    const checks: Record<string, CheckMark> = {};
    for (const c of checkRows.filter((x) => x.task_id === row.id)) {
      checks[c.task_item_id] = { worker_id: c.worker_id ?? "", at: c.checked_at };
    }

    return {
      id: row.id,
      scenario_key: row.scenario_key,
      scenario_title: meta.scenario_title ?? null,
      seeded: Boolean(meta.seeded),
      created_at: row.created_at,
      updated_at: row.updated_at,
      source_text: row.source_text,
      structured: instruction,
      translations: viTr && zhTr ? { vi: viTr, zh: zhTr } : null,
      verification: meta.verification ?? null,
      readback: viRb && zhRb ? { vi: viRb, zh: zhRb } : null,
      ack: meta.ack ?? { safety_reviewed: false },
      status: row.status,
      sent_at: meta.sent_at ?? null,
      understood_at: meta.understood_at ?? null,
      completed_at: meta.completed_at ?? null,
      confirmations: confirmationRows
        .filter((c) => c.task_id === row.id)
        .map((c) => ({
          id: c.id,
          worker_id: c.worker_id ?? "",
          member_name: c.member_name,
          lang: c.lang,
          auto: Boolean(c.auto),
          answers: c.answers as TaskRecord["confirmations"][number]["answers"],
          passed: c.passed,
          wrong_count: c.wrong_count,
          attempt: c.attempt,
          created_at: c.created_at,
        })),
      questions: questionRows
        .filter((q) => q.task_id === row.id)
        .map((q) => ({
          id: q.id,
          worker_id: q.worker_id ?? "",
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
      checks,
      gate: meta.gate ?? { can_send: false, reasons: [] },
      audit: meta.audit ?? [],
    };
  });

  return {
    version: STATE_VERSION,
    store: { id: storeId, name: storeRow.name, demo: true },
    unit_dict,
    tasks,
    initialized_at: new Date().toISOString(),
    reset_count: 0,
  };
}

// ---------------------------------------------------------------------------
// Bootstrap: store + manager member (one transaction via RPC) → optional seed
// ---------------------------------------------------------------------------

export async function amplifyEnsureStore(name = "KitchenBridge Demo Kitchen"): Promise<StoreRow> {
  assertToken();
  const existing = await findStoreRow();
  if (existing) return existing;

  // Preferred: atomic public.bootstrap_store(name) RPC (store + manager member in one transaction).
  try {
    const rpc = await rest<unknown>("rpc/bootstrap_store", {
      method: "POST",
      body: { p_name: name },
    });
    const id = typeof rpc === "string" ? rpc : Array.isArray(rpc) ? (rpc[0] as { bootstrap_store?: string })?.bootstrap_store : (rpc as { bootstrap_store?: string })?.bootstrap_store;
    if (id) {
      const rows = await rest<StoreRow[]>(`stores?select=*&id=eq.${encodeURIComponent(id)}&limit=1`);
      if (rows[0]) return rows[0];
    }
  } catch {
    // Fall through to the REST path (works even if the RPC is not deployed yet).
  }

  // REST fallback: create store → add creator as manager member.
  const created = await rest<StoreRow[]>("stores", {
    method: "POST",
    body: { name, default_worker_lang: "vi" },
    prefer: "return=representation",
  });
  const store = created[0];
  const members = await rest<{ id: string }[]>(`members?select=id&store_id=eq.${store.id}&limit=1`);
  if (!members.length) {
    await rest("members", {
      method: "POST",
      body: { store_id: store.id, display_name: "주방장", role: "manager", lang: "ko" },
      prefer: "return=minimal",
    });
  }
  return store;
}

/** Explicit seed/reset in Amplify mode: delete the store's tasks/units, then re-seed the Demo Kitchen. */
export async function amplifySeedDemo(resetCount = 1, lang: SourceLang = "en"): Promise<AppState> {
  const store = await amplifyEnsureStore();
  const storeId = store.id;
  await rest(`tasks?store_id=eq.${storeId}`, { method: "DELETE", prefer: "return=minimal" });
  await rest(`unit_dicts?store_id=eq.${storeId}`, { method: "DELETE", prefer: "return=minimal" });
  const seeded = await buildSeedState(resetCount, lang);
  seeded.store = { id: storeId, name: store.name, demo: true };
  await amplifySaveState(seeded);
  return seeded;
}

// ---------------------------------------------------------------------------
// Write path
// ---------------------------------------------------------------------------

export async function amplifySaveState(state: AppState): Promise<void> {
  assertToken();
  if (!state.store.id) {
    const store = await amplifyEnsureStore();
    state.store.id = store.id;
    if (!state.store.name || state.store.name.startsWith("KitchenBridge (not")) state.store.name = store.name;
  }
  const storeId = state.store.id;
  // PostgREST upsert: the conflict target is a URL parameter (?on_conflict=...);
  // Prefer carries only the resolution (a non-PK conflict target in Prefer is ignored → 409).
  const mergePrefer = "resolution=merge-duplicates,return=minimal";
  const upsertPath = (table: string, onConflict: string) => `${table}?on_conflict=${encodeURIComponent(onConflict)}`;

  if (state.unit_dict.length) {
    await rest(upsertPath("unit_dicts", "store_id,term,applies_to"), {
      method: "POST",
      prefer: mergePrefer,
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
    await rest(upsertPath("tasks", "id"), {
      method: "POST",
      prefer: mergePrefer,
      body: {
        id: t.id,
        store_id: storeId,
        source_text: t.source_text,
        source_lang: isKoreanText(t.source_text) ? "ko" : "en",
        status: t.status,
        scenario_key: t.scenario_key,
        structured: { instruction: t.structured },
        meta: {
          ack: t.ack,
          verification: t.verification,
          gate: t.gate,
          scenario_title: t.scenario_title,
          audit: t.audit,
          sent_at: t.sent_at,
          understood_at: t.understood_at,
          completed_at: t.completed_at,
          seeded: t.seeded,
        } satisfies TaskMeta,
        created_at: t.created_at,
        updated_at: t.updated_at,
      },
    });

    if (t.translations && t.readback) {
      for (const lang of ["vi", "zh"] as const) {
        const tr = t.translations[lang];
        const keys: Record<string, { correct: string; explain: string; explain_ko: string }> = {};
        const publicQs = t.readback[lang].map((q) => {
          keys[q.id] = { correct: q.correct, explain: q.explain, explain_ko: q.explain_ko };
          const { correct: _c, explain: _e, explain_ko: _ek, ...rest } = q;
          return rest;
        });
        await rest(upsertPath("task_translations", "task_id,lang"), {
          method: "POST",
          prefer: mergePrefer,
          body: {
            task_id: t.id,
            lang,
            title: tr.headline,
            steps: tr.steps,
            safety: tr.safety,
            // Answer keys never go into the member-readable translations row.
            readback: publicQs,
            verified: t.verification?.[lang]?.ok ?? false,
            engine: tr.engine,
          },
        });
        await rest(upsertPath("task_readback_keys", "task_id,lang"), {
          method: "POST",
          prefer: mergePrefer,
          body: { task_id: t.id, lang, keys },
        });
      }
    }

    // Confirmations first: the task_checks trigger requires a passed confirmation row
    // for the same (task_id, worker_id) to exist before a checklist item can be ticked.
    for (const c of t.confirmations) {
      await rest("confirmations", {
        method: "POST",
        // confirmations is append-only (SELECT + INSERT, manager-only insert).
        prefer: "resolution=ignore-duplicates,return=minimal",
        body: {
          id: c.id,
          task_id: t.id,
          worker_id: c.worker_id ?? "",
          member_name: c.member_name,
          lang: c.lang,
          auto: Boolean(c.auto),
          answers: c.answers,
          passed: c.passed,
          wrong_count: c.wrong_count,
          attempt: c.attempt,
          created_at: c.created_at,
        },
      });
    }

    // One tick per checklist item (who + when): replace the task's tick rows.
    await rest(`task_checks?task_id=eq.${t.id}`, { method: "DELETE", prefer: "return=minimal" });
    const checkRows = Object.entries(t.checks).map(([task_item_id, mark]) => ({
      task_id: t.id,
      task_item_id,
      worker_id: mark.worker_id ?? "",
      checked_at: mark.at,
    }));
    if (checkRows.length) {
      await rest(upsertPath("task_checks", "task_id,task_item_id"), {
        method: "POST",
        prefer: mergePrefer,
        body: checkRows,
      });
    }

    for (const q of t.questions) {
      await rest(upsertPath("questions", "id"), {
        method: "POST",
        prefer: mergePrefer,
        body: {
          id: q.id,
          task_id: t.id,
          worker_id: q.worker_id ?? "",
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
