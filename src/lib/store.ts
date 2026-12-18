import fs from "node:fs/promises";
import path from "node:path";
import { amplifyLoadState, amplifySaveState, isAmplifyDataEnabled } from "./amplify-data";
import { buildSeedState } from "./seed";
import type { AppState } from "./schema";

// ---------------------------------------------------------------------------
// KitchenBridge state store.
//  * Demo / local default → JSON file (`.data/state.json`)
//  * Deployed with Amplify backend → DATA_BACKEND=amplify → Amplify Data API
// All mutations run through `mutateState`, serialized with an in-process lock.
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

async function loadFileState(): Promise<AppState | null> {
  try {
    const raw = await fs.readFile(dataFile(), "utf8");
    return JSON.parse(raw) as AppState;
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
    return amplifyLoadState();
  }
  const existing = await loadFileState();
  if (existing) return existing;
  const seeded = await buildSeedState(0);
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

/** Demo reset: re-seed the 3 scenarios + the completed sample. */
export async function resetState(): Promise<AppState> {
  return withStateLock(async () => {
    const prev = isAmplifyDataEnabled() ? null : await loadFileState();
    const seeded = await buildSeedState((prev?.reset_count ?? 0) + 1);
    await saveState(seeded);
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
  }));
}
