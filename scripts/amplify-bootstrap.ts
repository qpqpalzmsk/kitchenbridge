/**
 * KitchenBridge — Amplify Gen 3 bootstrap (run after `aws amplifygen3 deploy`).
 *
 *   DATA_BACKEND=amplify \
 *   AMPLIFY_BACKEND_URL=https://...  AMPLIFY_BACKEND_PUBLISHABLE_KEY=hpk_v1_... \
 *   KB_ACCESS_TOKEN=<signed-in manager JWT> \
 *   npm run bootstrap:amplify -- --seed
 *
 * What it does (idempotent, explicit — never triggered by a GET):
 *   1) bootstrap_store() RPC creates the store + the caller's manager member row in one transaction
 *      (falls back to REST store → member if the RPC is not deployed yet).
 *   2) With --seed: clears the store's tasks/unit dictionary and writes the Demo Kitchen
 *      (3 scenarios + 1 completed card) through the Data API.
 *   3) Prints a SELECT-only health summary (no secrets).
 */
import {
  amplifyEnsureStore,
  amplifyHealthPing,
  amplifySeedDemo,
  isAmplifyDataEnabled,
  jwtSubject,
} from "../src/lib/amplify-data";

async function main() {
  if (!isAmplifyDataEnabled()) {
    console.error(
      "Not configured. Set DATA_BACKEND=amplify, AMPLIFY_BACKEND_URL, AMPLIFY_BACKEND_PUBLISHABLE_KEY and KB_ACCESS_TOKEN.",
    );
    process.exit(1);
  }
  if (!process.env.KB_ACCESS_TOKEN) {
    console.error("KB_ACCESS_TOKEN (signed-in manager JWT) is required — RLS only grants the authenticated role.");
    process.exit(1);
  }
  const seed = process.argv.includes("--seed") || process.argv.includes("--reset");

  const sub = jwtSubject(process.env.KB_ACCESS_TOKEN);
  const store = await amplifyEnsureStore();
  let seededTasks = 0;
  let resetCount = 0;
  if (seed) {
    const state = await amplifySeedDemo(1);
    seededTasks = state.tasks.length;
    resetCount = state.reset_count;
  }
  const ping = await amplifyHealthPing();
  console.log(
    JSON.stringify(
      {
        ok: ping.ok,
        jwt_sub: sub ? `${sub.slice(0, 8)}…` : null,
        store: { id: store.id, name: store.name },
        seeded: seed ? { tasks: seededTasks, reset_count: resetCount } : null,
        health: ping,
      },
      null,
      2,
    ),
  );
  if (!ping.ok) process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
