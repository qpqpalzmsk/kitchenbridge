import { NextResponse } from "next/server";
import { amplifyHealthPing, isAmplifyDataEnabled } from "@/lib/amplify-data";
import { bedrockModelId, isBedrockEnabled } from "@/lib/bedrock";
import { loadState } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * GET /api/health
 * Deployed with the Amplify backend, this runs an actual Data API query so the
 * backend counts as "used" and is not paused after 7 idle days (Basic plan).
 */
export async function GET() {
  const amplify = isAmplifyDataEnabled();
  let db: { ok: boolean; detail: string } = { ok: true, detail: "file store (demo mode)" };
  let taskCount: number | null = null;

  try {
    if (amplify) {
      db = await amplifyHealthPing();
    }
    const state = await loadState();
    taskCount = state.tasks.length;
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
      db,
      ai: {
        engine: isBedrockEnabled() ? "bedrock" : "deterministic",
        model: isBedrockEnabled() ? bedrockModelId() : null,
      },
      polly: { region: process.env.POLLY_REGION ?? null, zhVoice: process.env.POLLY_ZH_VOICE ?? "Zhiyu" },
      tasks: taskCount,
    },
    { status: ok ? 200 : 503 },
  );
}
