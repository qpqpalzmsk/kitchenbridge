import type { GateReason, PublicAppState, PublicTaskRecord, TaskStatus, WorkerLang } from "./schema";

export interface ApiBase {
  ok: boolean;
  code?: string;
  error?: string;
  reasons?: GateReason[];
}

export type ApiResult<T = Record<string, unknown>> = ApiBase & T;

export async function apiGet<T = Record<string, unknown>>(url: string): Promise<ApiResult<T>> {
  const res = await fetch(url, { cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ...data, ok: res.ok && data.ok !== false } as ApiResult<T>;
}

export async function apiSend<T = Record<string, unknown>>(
  url: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<ApiResult<T>> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ...data, ok: res.ok && data.ok !== false } as ApiResult<T>;
}

export const STATUS_LABEL: Record<TaskStatus, string> = {
  needs_clarification: "확인 필요",
  blocked: "발송 차단",
  ready: "발송 가능",
  sent: "발송됨",
  understood: "이해 확인됨 ✅",
  completed: "완료 ✅",
};

export function statusChipClass(status: TaskStatus): string {
  switch (status) {
    case "needs_clarification":
      return "bg-[#fdf3e2] text-[#8a4d04] border border-[#f0d5a6]";
    case "blocked":
      return "bg-[#fdeceb] text-[#a8261a] border border-[#f3b9b3]";
    case "ready":
      return "bg-[#eaf1fb] text-[#1d4f91] border border-[#bad0ee]";
    case "sent":
      return "bg-[#eef0f4] text-[#3d4a5c] border border-[#cfd6e0]";
    case "understood":
      return "bg-[#e7f3ec] text-[#11553a] border border-[#a9d6bd]";
    case "completed":
      return "bg-[#1b6b45] text-white border border-[#1b6b45]";
  }
}

export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("ko-KR", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
}

export interface StateResponse {
  state: PublicAppState;
  summary: {
    id: string;
    scenario_key: string | null;
    scenario_title: string | null;
    status: TaskStatus;
    source_text: string;
    updated_at: string;
    can_send: boolean;
    understood: boolean;
    workers_confirmed?: number;
    checked?: number;
    total?: number;
  }[];
  modes: {
    ai: "bedrock" | "deterministic";
    data: "amplify" | "file";
    initialized?: boolean;
    bootstrap_needed?: boolean;
    demo_auto?: boolean;
  };
}

export type TaskView = PublicTaskRecord;
export type { PublicTaskRecord, PublicAppState, WorkerLang };
/** Device-local worker id per language (demo): identifies who confirmed/checked on this browser. */
export function getWorkerId(lang: WorkerLang): string {
  if (typeof window === "undefined") return `demo-${lang}`;
  const key = `kb_worker_id_${lang}`;
  let id = window.localStorage.getItem(key);
  if (!id) {
    const rand = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
    id = `${lang}-${rand}`;
    window.localStorage.setItem(key, id);
  }
  return id;
}
