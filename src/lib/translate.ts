import {
  ACTION_LEX,
  ITEM_LEX,
  SAFETY_KIND_LEX,
  UI_TEXT,
  lex,
  translateFreeText,
  translateItem,
  translateStorage,
  translateUnit,
} from "./lexicon";
import type {
  Deadline,
  Quantity,
  SafetyItem,
  StructuredInstruction,
  TaskItem,
  Translation,
  WorkerLang,
} from "./schema";

// ---------------------------------------------------------------------------
// Deterministic translation: composed from the structured fields, so every
// number/time/allergen comes straight from the source text.
// ---------------------------------------------------------------------------

export function formatQuantity(quantity: Quantity | null, lang: WorkerLang): string | null {
  if (!quantity || quantity.value === null || !quantity.unit) return null;
  const unitTr = translateUnit(quantity.unit, lang);
  const main = lang === "zh" ? `${quantity.value}${unitTr}` : `${quantity.value} ${unitTr}`;
  if (quantity.normalized && quantity.normalized.note) {
    const normUnit = translateUnit(quantity.normalized.unit, lang);
    const norm =
      lang === "zh"
        ? `${quantity.normalized.value}${normUnit}`
        : `${quantity.normalized.value} ${normUnit}`;
    return lang === "zh" ? `${main} (${norm})` : `${main} (${norm})`;
  }
  return main;
}

export function quantityExplain(quantity: Quantity, lang: WorkerLang): string {
  const unitTr = translateUnit(quantity.unit, lang);
  const main = lang === "zh" ? `${quantity.value}${unitTr}` : `${quantity.value} ${unitTr}`;
  if (quantity.normalized && quantity.normalized.note) {
    const normUnit = translateUnit(quantity.normalized.unit, lang);
    const norm =
      lang === "zh"
        ? `${quantity.normalized.value}${normUnit}`
        : `${quantity.normalized.value} ${normUnit}`;
    const m = quantity.normalized.note.match(/^1(\S+?)\s*=\s*(\d+(?:\.\d+)?)\s*(\S+)$/);
    const note = m
      ? lang === "zh"
        ? `1${translateUnit(m[1], lang)} = ${m[2]}${translateUnit(m[3], lang)}`
        : `1 ${translateUnit(m[1], lang)} = ${m[2]} ${translateUnit(m[3], lang)}`
      : translateFreeText(quantity.normalized.note, lang);
    return lang === "zh" ? `${main}，${note}，共${norm}。` : `${main}, ${note}, tổng ${norm}.`;
  }
  return lang === "zh" ? `${main}。` : `${main}.`;
}

export function formatDeadline(deadline: Deadline | null, lang: WorkerLang): string | null {
  if (!deadline) return null;
  if (deadline.time) {
    return lang === "vi" ? `Trước ${deadline.time}` : `${deadline.time} 前`;
  }
  return lang === "vi" ? `Trước ${deadline.raw}` : `${deadline.raw} 前`;
}

export function formatDuration(durationKo: string | null, lang: WorkerLang): string | null {
  if (!durationKo) return null;
  const m = durationKo.match(/(\d+(?:\.\d+)?|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(분|시간)/);
  if (!m) {
    // English source duration: "30 minutes" / "2 hours"
    const en = durationKo.match(/(\d+(?:\.\d+)?)\s*(minutes?|mins?|hours?|hrs?)\b/i);
    if (en) {
      const isHour = /^h/i.test(en[2]);
      return lang === "vi" ? `${en[1]} ${isHour ? "giờ" : "phút"}` : `${en[1]}${isHour ? "小时" : "分钟"}`;
    }
    return translateFreeText(durationKo, lang);
  }
  const numMap: Record<string, number> = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 };
  const n = /^\d/.test(m[1]) ? m[1] : String(numMap[m[1]] ?? m[1]);
  if (m[2] === "분") return lang === "vi" ? `${n} phút` : `${n}分钟`;
  return lang === "vi" ? `${n} giờ` : `${n}小时`;
}

export function translateTitle(task: TaskItem, lang: WorkerLang): string {
  const item = translateItem(task.item, lang);
  const qty = formatQuantity(task.quantity, lang);
  const action = lex(lang, ACTION_LEX[task.action_code], task.action_ko);
  return [item, qty, action].filter(Boolean).join(lang === "zh" ? " " : " ");
}

export function translateSafetyItem(s: SafetyItem, lang: WorkerLang): { badge: string; text: string } {
  const badge = lex(lang, SAFETY_KIND_LEX[s.kind], s.kind);
  if (s.kind === "allergy") {
    const allergen = s.allergen ? translateItem(s.allergen, lang) ?? s.allergen : null;
    if (allergen) {
      return {
        badge,
        text:
          lang === "vi"
            ? `Dị ứng ${allergen}: tuyệt đối KHÔNG dùng hoặc đưa ra món có ${allergen}.`
            : `过敏：${allergen} — 绝对禁止使用或出品含${allergen}的菜品。`,
      };
    }
    return {
      badge,
      text:
        lang === "vi"
          ? "Cảnh báo dị ứng — tuyệt đối không đưa ra món có chất gây dị ứng."
          : "过敏警告 — 绝对禁止出品含过敏原的菜品。",
    };
  }
  const map: Record<string, { vi: string; zh: string }> = {
    fire: {
      vi: "Cẩn thận lửa / bếp gas. Tắt bếp sau khi dùng.",
      zh: "注意明火/燃气。使用后关闭炉火。",
    },
    knife: { vi: "Cẩn thận dao — tránh bị cắt.", zh: "小心刀 — 避免切伤。" },
    hot: { vi: "Cẩn thận bỏng — đồ nóng.", zh: "小心烫伤 — 高温。" },
    hygiene: { vi: "Vệ sinh: rửa tay sạch trước khi làm.", zh: "卫生：操作前先洗手。" },
    other: { vi: "Chú ý an toàn.", zh: "注意安全。" },
  };
  const entry = map[s.kind] ?? map.other;
  return { badge, text: lang === "vi" ? entry.vi : entry.zh };
}

export function translateInstruction(
  structured: StructuredInstruction,
  lang: WorkerLang,
): Translation {
  const t = UI_TEXT[lang];
  const steps = structured.tasks.map((task) => {
    const noteText = task.note_ko ? translateFreeText(task.note_ko, lang) : null;
    return {
      task_id: task.id,
      title: translateTitle(task, lang),
      quantity_text: formatQuantity(task.quantity, lang),
      deadline_text: formatDeadline(task.deadline, lang),
      duration_text: formatDuration(task.duration_ko, lang),
      location_text: task.location ? translateStorage(task.location, lang) : null,
      note_text: noteText,
      source_ko: task.source_clause,
    };
  });
  const safety = structured.safety.map((s) => {
    const tr = translateSafetyItem(s, lang);
    return {
      id: s.id,
      kind: s.kind,
      badge: tr.badge,
      text: tr.text,
      source_ko: s.detail_ko,
    };
  });
  return {
    lang,
    headline: t.headline,
    steps,
    safety,
    listen_supported: lang === "zh",
    speaker_note:
      lang === "zh"
        ? "Hỗ trợ nghe: giọng tiếng Trung (Web Speech / Amazon Polly cmn-CN)."
        : "Chỉ văn bản: Amazon Polly không hỗ trợ tiếng Việt. Chữ lớn + biểu tượng + danh sách kiểm tra.",
    engine: "deterministic",
  };
}

/** Compose worker-language text for the "listen" button (zh only). */
export function buildListenScript(structured: StructuredInstruction, lang: WorkerLang): string {
  const tr = translateInstruction(structured, lang);
  const lines: string[] = [];
  for (const s of tr.safety) lines.push(`${s.badge}: ${s.text}`);
  tr.steps.forEach((st, i) => {
    const parts = [st.title];
    if (st.quantity_text) parts.push(st.quantity_text);
    if (st.deadline_text) parts.push(st.deadline_text);
    if (st.location_text) parts.push(st.location_text);
    lines.push(`${i + 1}. ${parts.join("，")}`);
  });
  return lines.join("\n");
}

export { ITEM_LEX };
