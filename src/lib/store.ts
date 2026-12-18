import fs from "node:fs/promises";
import path from "node:path";
import {
  amplifyLoadState,
  amplifySaveState,
  amplifySeedDemo,
  isAmplifyDataEnabled,
} from "./amplify-data";
import type { SourceLang } from "./demo-data";
import { buildSeedState } from "./seed";
import { STATE_VERSION, type AppState, type CheckMark } from "./schema";

// ---------------------------------------------------------------------------
// KitchenBridge state store.
//  * Demo / local default → JSON file (`.data/state.json`)
//  * Deployed with Amplify backend → DATA_BACKEND=amplify → Amplify Data API
// All mutations run through `mutateState`, serialized with an in-process lock.
//
// Round-2 notes:
//  * `peekState()` is read-only — used by /api/health so a GET never writes.
//  * GET /api/state auto-seeds ONLY the local file store (demo convenience);
//    in Amplify mode seeding happens only through an explicit POST.
//  * Old v1 state files are migrated on read (boolean checks → {worker_id, at}).
// ---------------------------------------------------------------------------

export function dataFile(): string {
  return process.env.KITCHENBRIDGE_DATA_FILE || path.join(process.cwd(), ".data", "state.json");
}

let chain: Promise<unknown> = Promise.resolve();

export function withStateLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn);
  chain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

/** v1 → v2 migration: checks were booleans; confirmations/questions had no worker_id. */
export function normalizeState(raw: unknown): AppState {
  const s = raw as AppState & { tasks?: unknown[] };
  if (!s || !Array.isArray(s.tasks)) throw new Error("invalid state");
  for (const t of s.tasks as Array<Record<string, unknown>>) {
    if (typeof t.seeded !== "boolean") t.seeded = false;
    const confirmations = (t.confirmations as Array<Record<string, unknown>> | undefined) ?? [];
    for (const c of confirmations) {
      if (typeof c.worker_id !== "string" || !c.worker_id) c.worker_id = `legacy-${String(c.lang ?? "vi")}`;
      if (typeof c.auto !== "boolean") c.auto = false;
    }
    const questions = (t.questions as Array<Record<string, unknown>> | undefined) ?? [];
    for (const q of questions) {
      if (typeof q.worker_id !== "string") q.worker_id = "";
    }
    const passedWorker = confirmations.find((c) => c.passed)?.worker_id as string | undefined;
    const checksRaw = (t.checks as Record<string, unknown> | undefined) ?? {};
    const checks: Record<string, CheckMark> = {};
    for (const [itemId, v] of Object.entries(checksRaw)) {
      if (v === true) {
        checks[itemId] = {
          worker_id: passedWorker ?? "legacy-device",
          at: (t.updated_at as string) ?? (t.created_at as string) ?? new Date().toISOString(),
        };
      } else if (v && typeof v === "object" && typeof (v as CheckMark).at === "string") {
        const m = v as CheckMark;
        checks[itemId] = { worker_id: typeof m.worker_id === "string" ? m.worker_id : "legacy-device", at: m.at };
      }
    }
    t.checks = checks;
  }
  s.version = STATE_VERSION;
  return s as AppState;
}

async function loadFileState(): Promise<AppState | null> {
  try {
    const raw = await fs.readFile(dataFile(), "utf8");
    return normalizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** Read-only peek — never creates or writes the state file (for /api/health). */
export async function peekState(): Promise<AppState | null> {
  if (isAmplifyDataEnabled()) return null;
  try {
    const raw = await fs.readFile(dataFile(), "utf8");
    return normalizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

async function saveFileState(state: AppState): Promise<void> {
  const file = dataFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(state, null, 1), "utf8");
  await fs.rename(tmp, file);
}

export async function saveState(state: AppState): Promise<void> {
  if (isAmplifyDataEnabled()) {
    await amplifySaveState(state);
    return;
  }
  await saveFileState(state);
}

export async function loadState(): Promise<AppState> {
  if (isAmplifyDataEnabled()) {
    // Read-only in Amplify mode: no store/member/seed writes on GET.
    return amplifyLoadState();
  }
  const existing = await loadFileState();
  if (existing) return existing;
  const seeded = await buildSeedState(0, "en");
  await saveFileState(seeded);
  return seeded;
}

/** Read-modify-write one state change atomically. */
export async function mutateState<T>(fn: (state: AppState) => Promise<{ state: AppState; result: T }>): Promise<T> {
  return withStateLock(async () => {
    const state = await loadState();
    const { state: next, result } = await fn(state);
    await saveState(next);
    return result;
  });
}

/** Demo reset: re-seed the 3 scenarios + the completed sample (explicit POST only). */
export async function resetState(lang: SourceLang = "en"): Promise<AppState> {
  return withStateLock(async () => {
    if (isAmplifyDataEnabled()) {
      return amplifySeedDemo(1, lang);
    }
    const prev = await loadFileState();
    const seeded = await buildSeedState((prev?.reset_count ?? 0) + 1, lang);
    await saveFileState(seeded);
    return seeded;
  });
}

export function taskSummary(state: AppState) {
  return state.tasks.map((t) => ({
    id: t.id,
    scenario_key: t.scenario_key,
    scenario_title: t.scenario_title,
    status: t.status,
    source_text: t.source_text,
    created_at: t.created_at,
    updated_at: t.updated_at,
    can_send: t.gate.can_send,
    understood: t.confirmations.some((c) => c.passed),
    workers_confirmed: new Set(t.confirmations.filter((c) => c.passed).map((c) => c.worker_id)).size,
    checked: Object.keys(t.checks).length,
    total: t.structured.tasks.length,
  }));
}
