import { NextResponse } from "next/server";
import { PipelineError } from "./pipeline";

export function jsonOk(data: Record<string, unknown>, status = 200) {
  return NextResponse.json({ ok: true, ...data }, { status });
}

export function jsonError(code: string, error: string, status = 400, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, code, error, ...extra }, { status });
}

export function handleError(err: unknown) {
  if (err instanceof PipelineError || (err && typeof err === "object" && "code" in err)) {
    const e = err as PipelineError;
    const status = e.code === "blocked" || e.code === "readback_required" || e.code === "not_checker" ? 409 : e.code === "not_found" ? 404 : e.code === "amplify_auth_required" ? 503 : 400;
    return jsonError(e.code, e.message, status, { reasons: e.reasons ?? [] });
  }
  console.error("[kitchenbridge api] unexpected error:", err);
  return jsonError("internal", err instanceof Error ? err.message : String(err), 500);
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}
