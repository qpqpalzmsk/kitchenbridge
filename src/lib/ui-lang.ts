// Pure (server-safe) UI language helpers — importable from both server and client code.

export type UiLang = "en" | "ko";
export const UI_COOKIE = "kb_ui_lang";
export const UI_STORAGE_KEY = "kb_ui_lang";
export const DEFAULT_UI_LANG: UiLang = "en";

export function normalizeUiLang(v: string | null | undefined): UiLang | null {
  if (!v) return null;
  const s = v.trim().toLowerCase();
  if (s === "ko" || s === "kr" || s === "korean") return "ko";
  if (s === "en" || s === "english") return "en";
  return null;
}
