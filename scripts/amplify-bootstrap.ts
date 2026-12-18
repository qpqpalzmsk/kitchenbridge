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
  amplifyAuthMode,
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
  const token = process.env.KB_ACCESS_TOKEN?.trim();
  const hasAwsCreds = Boolean(
    process.env.AWS_ACCESS_KEY_ID ||
      process.env.AWS_PROFILE ||
      process.env.AWS_SHARED_CREDENTIALS_FILE ||
      process.env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI ||
      process.env.AWS_CONTAINER_CREDENTIALS_FULL_URI ||
      process.env.AWS_WEB_IDENTITY_TOKEN_FILE,
  );
  if (!token && !hasAwsCreds) {
    console.error(
      "No Data API credentials: set KB_ACCESS_TOKEN (a fresh signed-in member JWT — it lasts 15 minutes) or provide AWS credentials so the request is SigV4-signed as service_role.",
    );
    process.exit(1);
  }
  const seed = process.argv.includes("--seed") || process.argv.includes("--reset");

  const sub = token ? jwtSubject(token) : null;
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
        auth_mode: amplifyAuthMode(),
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
