import { NextResponse } from "next/server";
import { amplifyAuthMode, amplifyHealthPing, isAmplifyDataEnabled } from "@/lib/amplify-data";
import { bedrockModelId, isBedrockEnabled } from "@/lib/bedrock";
import { peekState } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * GET /api/health — side-effect FREE.
 *  * file mode: reads .data/state.json only; never seeds or creates the file.
 *  * Amplify mode: SELECT-only Data API ping (keeps a Basic backend from pausing
 *    after 7 idle days) and reports bootstrap status.
 * Not initialised yet is a healthy 200 with `initialized: false` (503 only when
 * the database itself is unreachable). No model id / region / token is exposed.
 */
export async function GET() {
  const amplify = isAmplifyDataEnabled();
  let db: { ok: boolean; detail: string } = { ok: true, detail: "file store (demo mode)" };
  let bootstrap: { stores: number; members: number; tasks: number; ready: boolean } | null = null;
  let taskCount: number | null = null;
  let initialized = false;
  const hints: string[] = [];

  try {
    if (amplify) {
      const ping = await amplifyHealthPing();
      db = { ok: ping.ok, detail: ping.detail };
      bootstrap = ping.bootstrap;
      initialized = Boolean(ping.bootstrap?.ready);
      taskCount = ping.bootstrap ? ping.bootstrap.tasks : null;
      if (!ping.ok) {
        if (!process.env.KB_ACCESS_TOKEN) hints.push("No KB_ACCESS_TOKEN and SigV4 read failed — check the server's AWS credentials (Amplify environment role) or set a signed-in member JWT.");
        else hints.push("Check AMPLIFY_BACKEND_URL / publishable key and that migrations were applied.");
      } else if (!initialized) {
        hints.push("Backend is empty. POST /api/demo/reset (or `npm run bootstrap:amplify`) to create the store, manager member and demo seed.");
      }
    } else {
      const state = await peekState();
      initialized = state !== null;
      taskCount = state ? state.tasks.length : null;
      if (!state) hints.push("State file not created yet. Open / or POST /api/demo/reset to seed the demo kitchen.");
    }
  } catch (err) {
    db = { ok: false, detail: err instanceof Error ? err.message : String(err) };
  }

  const ok = db.ok;
  return NextResponse.json(
    {
      ok,
      service: "kitchenbridge",
      time: new Date().toISOString(),
      dataBackend: amplify ? "amplify-data-api" : "file",
      auth: amplify ? amplifyAuthMode() : null,
      initialized,
      db,
      bootstrap,
      ai: {
        engine: isBedrockEnabled() ? "bedrock" : "deterministic",
        bedrock_configured: isBedrockEnabled(),
        model_configured: isBedrockEnabled() ? Boolean(bedrockModelId()) : false,
      },
      polly: { configured: Boolean(process.env.POLLY_REGION), zhVoice: process.env.POLLY_ZH_VOICE ?? "Zhiyu" },
      tasks: taskCount,
      hints,
    },
    { status: ok ? 200 : 503 },
  );
}
