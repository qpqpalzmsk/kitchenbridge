import { createHash, timingSafeEqual } from "node:crypto";
import { isAmplifyDataEnabled } from "@/lib/amplify-data";
import { handleError, jsonError, jsonOk, readJson } from "@/lib/http";
import { publicState } from "@/lib/public";
import { resetState, taskSummary } from "@/lib/store";

export const dynamic = "force-dynamic";

interface Body {
  /** Source language of the seeded instructions: "en" (default) or "ko". */
  lang?: string;
}

// ---------------------------------------------------------------------------
// POST /api/demo/reset — explicit re-seed of the Demo Kitchen
// (3 scenarios + 1 completed card).
//
// Protection (the demo state is shared by every visitor):
//  1. Same-origin only — a browser POST from another site (Origin / Sec-Fetch-Site
//     mismatch) is rejected with 403 cross_origin (CSRF).
//  2. The public reset is locked to the ENGLISH seed. On the hosted app
//     (`DATA_BACKEND=amplify`) — or whenever an operator token is configured —
//     `lang: "ko"` returns 403 `lang_locked` unless the caller presents the
//     operator header `x-kb-reset-token` (env `KB_RESET_TOKEN`). A stranger can
//     therefore never flip the shared demo to Korean; the worst an arbitrary
//     caller can do is restore the canonical English seed.
//  3. Rate limits — a global 800 ms burst throttle plus a per-IP cap
//     (20 resets / minute) so random callers cannot churn the shared store.
// Plain local development (file store, no token configured) keeps `lang: "ko"`
// for E2E tests and Korean-source demos.
// ---------------------------------------------------------------------------

/** Simple in-process burst throttle: the public demo reset is shared, so reject bursts. */
let lastResetAt = 0;

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_PER_IP = 20;
const hits = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "local";
}

function rateLimited(ip: string, now: number): boolean {
  if (hits.size > 5000) hits.clear();
  const entry = hits.get(ip);
  if (!entry || now >= entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_MAX_PER_IP;
}

function sameOrigin(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site === "cross-site") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser client (curl / server-side job)
  try {
    const o = new URL(origin);
    const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host).split(",")[0].trim();
    return o.host === host;
  } catch {
    return false;
  }
}

function tokenMatches(req: Request): boolean {
  const expected = process.env.KB_RESET_TOKEN ?? "";
  if (!expected) return false;
  const got = req.headers.get("x-kb-reset-token") ?? "";
  const a = createHash("sha256").update(expected).digest();
  const b = createHash("sha256").update(got).digest();
  return timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) {
      return jsonError("cross_origin", "Cross-origin demo reset is not allowed.", 403);
    }
    const body = await readJson<Body>(req);
    const raw = (body.lang ?? "en").toString().trim().toLowerCase();
    if (raw !== "en" && raw !== "ko") {
      return jsonError("bad_request", "lang must be 'en' or 'ko'.", 400);
    }
    const now = Date.now();
    if (rateLimited(clientIp(req), now)) {
      return jsonError("too_many_requests", "Too many reset requests. Please try again in a minute.", 429);
    }
    if (raw === "ko") {
      const locked = isAmplifyDataEnabled() || Boolean(process.env.KB_RESET_TOKEN);
      if (locked && !tokenMatches(req)) {
        return jsonError(
          "lang_locked",
          "The shared public demo always resets to the English seed (lang: 'en'). Korean seed is an operator-only action.",
          403,
        );
      }
    }
    if (now - lastResetAt < 800) {
      return jsonError("too_many_requests", "Please wait a moment before resetting again.", 429);
    }
    lastResetAt = now;
    const state = await resetState(raw as "en" | "ko");
    return jsonOk({ state: publicState(state), summary: taskSummary(state) });
  } catch (err) {
    return handleError(err);
  }
}
