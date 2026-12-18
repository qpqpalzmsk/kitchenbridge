import type { WorkerLang } from "./schema";

// ---------------------------------------------------------------------------
// KitchenBridge — deterministic translation lexicon (Vietnamese / Chinese)
// Used in Demo mode and as the failed-LLM fallback. The live Bedrock adapter
// (src/lib/bedrock.ts) replaces this when BEDROCK_REGION + AI_MODEL_ID are set.
// ---------------------------------------------------------------------------

export interface Lex {
  vi: string;
  zh: string;
}

export const ITEM_LEX: Record<string, Lex> = {
  양념재료: { vi: "nguyên liệu gia vị", zh: "调料材料" },
  "양념 재료": { vi: "nguyên liệu gia vị", zh: "调料材料" },
  새우볶음밥: { vi: "cơm rang tôm", zh: "虾仁炒饭" },
  "새우 볶음밥": { vi: "cơm rang tôm", zh: "虾仁炒饭" },
  볶음밥: { vi: "cơm rang", zh: "炒饭" },
  김치찌개: { vi: "canh kimchi", zh: "泡菜汤" },
  갈비: { vi: "sườn nướng", zh: "烤排骨" },
  돼지고기: { vi: "thịt heo", zh: "猪肉" },
  양파: { vi: "hành tây", zh: "洋葱" },
  땅콩: { vi: "đậu phộng", zh: "花生" },
  새우: { vi: "tôm", zh: "虾" },
  양념: { vi: "gia vị", zh: "调料" },
  간장: { vi: "nước tương", zh: "酱油" },
  설탕: { vi: "đường", zh: "白糖" },
  마늘: { vi: "tỏi", zh: "大蒜" },
  소금: { vi: "muối", zh: "盐" },
  후추: { vi: "tiêu", zh: "胡椒" },
  참기름: { vi: "dầu mè", zh: "香油" },
  주방바닥: { vi: "sàn bếp", zh: "厨房地板" },
  "주방 바닥": { vi: "sàn bếp", zh: "厨房地板" },
  바닥: { vi: "sàn", zh: "地板" },
  반찬: { vi: "món ăn kèm", zh: "小菜" },
  김치: { vi: "kimchi", zh: "泡菜" },
  냉동고: { vi: "tủ đông", zh: "冷冻室" },
  냉장고: { vi: "tủ lạnh", zh: "冰箱" },
  찬물: { vi: "nước lạnh", zh: "冷水" },
  물: { vi: "nước", zh: "水" },
  밥: { vi: "cơm", zh: "米饭" },
  국: { vi: "canh", zh: "汤" },
  고기: { vi: "thịt", zh: "肉" },
  감자: { vi: "khoai tây", zh: "土豆" },
  배추: { vi: "cải thảo", zh: "白菜" },
  대파: { vi: "hành lá", zh: "大葱" },
  당근: { vi: "cà rốt", zh: "胡萝卜" },
  계란: { vi: "trứng", zh: "鸡蛋" },
  달걀: { vi: "trứng", zh: "鸡蛋" },
  우유: { vi: "sữa", zh: "牛奶" },
  밀가루: { vi: "bột mì", zh: "面粉" },
  호두: { vi: "óc chó", zh: "核桃" },
  견과류: { vi: "các loại hạt", zh: "坚果" },
  생선: { vi: "cá", zh: "鱼" },
  조개: { vi: "nghêu", zh: "贝类" },
  복숭아: { vi: "đào", zh: "桃子" },
  토마토: { vi: "cà chua", zh: "番茄" },
  메밀: { vi: "kiều mạch", zh: "荞麦" },
  참깨: { vi: "vừng", zh: "芝麻" },
  콩: { vi: "đậu nành", zh: "大豆" },
  리터: { vi: "lít", zh: "升" },
  // --- English source items (EN mode) ---
  galbi: { vi: "sườn nướng", zh: "烤排骨" },
  "pork ribs": { vi: "sườn heo", zh: "猪排骨" },
  ribs: { vi: "sườn", zh: "排骨" },
  onion: { vi: "hành tây", zh: "洋葱" },
  onions: { vi: "hành tây", zh: "洋葱" },
  "kimchi stew": { vi: "canh kimchi", zh: "泡菜汤" },
  "shrimp fried rice": { vi: "cơm rang tôm", zh: "虾仁炒饭" },
  "fried rice": { vi: "cơm rang", zh: "炒饭" },
  "seasoning ingredients": { vi: "nguyên liệu gia vị", zh: "调料材料" },
  seasoning: { vi: "gia vị", zh: "调料" },
  shrimp: { vi: "tôm", zh: "虾" },
  peanuts: { vi: "đậu phộng", zh: "花生" },
  peanut: { vi: "đậu phộng", zh: "花生" },
  "kitchen floor": { vi: "sàn bếp", zh: "厨房地板" },
  floor: { vi: "sàn", zh: "地板" },
  "cold water": { vi: "nước lạnh", zh: "冷水" },
  water: { vi: "nước", zh: "水" },
  garlic: { vi: "tỏi", zh: "大蒜" },
  sugar: { vi: "đường", zh: "白糖" },
  salt: { vi: "muối", zh: "盐" },
  pepper: { vi: "tiêu", zh: "胡椒" },
  "soy sauce": { vi: "nước tương", zh: "酱油" },
  "sesame oil": { vi: "dầu mè", zh: "香油" },
  pork: { vi: "thịt heo", zh: "猪肉" },
  chicken: { vi: "thịt gà", zh: "鸡肉" },
  beef: { vi: "thịt bò", zh: "牛肉" },
  rice: { vi: "cơm", zh: "米饭" },
  egg: { vi: "trứng", zh: "鸡蛋" },
  eggs: { vi: "trứng", zh: "鸡蛋" },
  milk: { vi: "sữa", zh: "牛奶" },
  soup: { vi: "canh", zh: "汤" },
  fish: { vi: "cá", zh: "鱼" },
};

export const ACTION_LEX: Record<string, Lex> = {
  slice: { vi: "cắt thái", zh: "切片" },
  chop: { vi: "băm nhỏ", zh: "切碎" },
  put_in: { vi: "cho vào", zh: "放入" },
  boil: { vi: "nấu chín", zh: "煮" },
  stirfry: { vi: "xào", zh: "炒" },
  fry: { vi: "chiên", zh: "油炸" },
  blanch: { vi: "trần", zh: "焯水" },
  thaw: { vi: "rã đông", zh: "解冻" },
  marinate: { vi: "ướp", zh: "腌制" },
  portion: { vi: "chia phần", zh: "分装" },
  take_out: { vi: "lấy ra", zh: "取出" },
  wash: { vi: "rửa", zh: "清洗" },
  wipe: { vi: "lau", zh: "擦拭" },
  prepare: { vi: "chuẩn bị", zh: "准备" },
  cook: { vi: "nấu", zh: "烹调" },
  heat: { vi: "hâm nóng", zh: "加热" },
  turn_on: { vi: "bật", zh: "打开" },
  turn_off: { vi: "tắt", zh: "关闭" },
};

export const UNIT_LEX: Record<string, Lex> = {
  kg: { vi: "kg", zh: "公斤" },
  g: { vi: "g", zh: "克" },
  ml: { vi: "ml", zh: "毫升" },
  L: { vi: "lít", zh: "升" },
  리터: { vi: "lít", zh: "升" },
  박스: { vi: "thùng", zh: "箱" },
  봉지: { vi: "túi", zh: "袋" },
  솥: { vi: "nồi", zh: "锅" },
  인분: { vi: "phần", zh: "份" },
  개: { vi: "cái", zh: "个" },
  모: { vi: "khay", zh: "板" },
  판: { vi: "vỉ", zh: "板" },
  바가지: { vi: "gáo", zh: "瓢" },
  꼬집: { vi: "nhúm", zh: "撮" },
  줌: { vi: "nắm", zh: "把" },
  스푼: { vi: "thìa", zh: "勺" },
  컵: { vi: "cốc", zh: "杯" },
  통: { vi: "thùng", zh: "桶" },
  망: { vi: "túi lưới", zh: "网袋" },
  케이스: { vi: "thùng", zh: "箱" },
  포: { vi: "gói", zh: "包" },
  마리: { vi: "con", zh: "只" },
  쪽: { vi: "miếng", zh: "块" },
  근: { vi: "cân", zh: "斤" },
  시간: { vi: "giờ", zh: "小时" },
  분: { vi: "phút", zh: "分钟" },
  // --- English source units (EN mode) ---
  box: { vi: "thùng", zh: "箱" },
  bag: { vi: "túi", zh: "袋" },
  pot: { vi: "nồi", zh: "锅" },
  serving: { vi: "phần", zh: "份" },
  piece: { vi: "cái", zh: "个" },
  tray: { vi: "khay", zh: "板" },
  pack: { vi: "gói", zh: "包" },
  cup: { vi: "cốc", zh: "杯" },
  spoon: { vi: "thìa", zh: "勺" },
  pinch: { vi: "nhúm", zh: "撮" },
  handful: { vi: "nắm", zh: "把" },
  bunch: { vi: "bó", zh: "把" },
  bottle: { vi: "chai", zh: "瓶" },
  can: { vi: "lon", zh: "罐" },
  tub: { vi: "hộp", zh: "桶" },
  case: { vi: "thùng", zh: "箱" },
  plate: { vi: "đĩa", zh: "盘" },
  pan: { vi: "chảo", zh: "锅" },
  bowl: { vi: "bát", zh: "碗" },
};

export const STORAGE_LEX: Record<string, Lex> = {
  냉장고: { vi: "Tủ lạnh", zh: "冰箱" },
  냉동고: { vi: "Tủ đông", zh: "冷冻室" },
  싱크대: { vi: "Bồn rửa", zh: "水槽" },
  조리대: { vi: "Quầy bếp", zh: "操作台" },
  선반: { vi: "Kệ", zh: "货架" },
  창고: { vi: "Kho", zh: "仓库" },
  워머: { vi: "Tủ ấm", zh: "保温柜" },
  보온밥솥: { vi: "Nồi cơm điện", zh: "保温饭锅" },
  오븐: { vi: "Lò nướng", zh: "烤箱" },
  튀김기: { vi: "Máy chiên", zh: "油炸机" },
  // --- English source storage words (EN mode) ---
  fridge: { vi: "Tủ lạnh", zh: "冰箱" },
  freezer: { vi: "Tủ đông", zh: "冷冻室" },
  sink: { vi: "Bồn rửa", zh: "水槽" },
  counter: { vi: "Quầy bếp", zh: "操作台" },
  shelf: { vi: "Kệ", zh: "货架" },
  storage: { vi: "Kho", zh: "仓库" },
  warmer: { vi: "Tủ ấm", zh: "保温柜" },
  oven: { vi: "Lò nướng", zh: "烤箱" },
  fryer: { vi: "Máy chiên", zh: "油炸机" },
};

export const SAFETY_KIND_LEX: Record<string, Lex> = {
  allergy: { vi: "DỊ ỨNG", zh: "过敏" },
  fire: { vi: "CẨN THẬN LỬA", zh: "注意明火" },
  knife: { vi: "CẨN THẬN DAO", zh: "小心刀" },
  hot: { vi: "BỎNG NÓNG", zh: "小心烫伤" },
  hygiene: { vi: "VỆ SINH", zh: "卫生" },
  other: { vi: "CHÚ Ý", zh: "注意" },
};

export function lex(lang: WorkerLang, entry: Lex | undefined, fallback: string): string {
  if (!entry) return fallback;
  return lang === "vi" ? entry.vi : entry.zh;
}

/** Translate an item name; falls back to a token-by-token replacement, then to the Korean original. */
export function translateItem(item: string | null, lang: WorkerLang): string | null {
  if (!item) return null;
  const key = item.replace(/\s+/g, " ").trim();
  if (ITEM_LEX[key]) return lex(lang, ITEM_LEX[key], key);
  const compact = key.replace(/\s+/g, "");
  if (ITEM_LEX[compact]) return lex(lang, ITEM_LEX[compact], compact);
  return translateFreeText(key, lang);
}

/** Best-effort phrase translation for short owner clarifications / notes. Unknown words stay in Korean. */
export function translateFreeText(text: string, lang: WorkerLang): string {
  const canned = NOTE_EN_LEX[text.trim().toLowerCase()];
  if (canned) return lex(lang, canned, text.trim());
  let out = text.trim();
  // "1kg당" → "mỗi 1kg" / "每1公斤"
  out = out.replace(/(\d+(?:\.\d+)?)\s*(kg|g|ml|L)\s*당/g, (_m, n: string, u: string) => {
    const unit = u === "L" ? (lang === "vi" ? "lít" : "升") : lex(lang, UNIT_LEX[u], u);
    return lang === "vi" ? `mỗi ${n} ${unit}` : `每${n}${unit}`;
  });
  // longest keys first so "양념 재료" wins over "양념"
  const keys = Object.keys(ITEM_LEX).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    if (out.includes(k)) {
      const tr = lex(lang, ITEM_LEX[k], k);
      out = out.split(k).join(tr);
    }
  }
  return out;
}

export function translateUnit(unit: string | null, lang: WorkerLang): string {
  if (!unit) return "";
  const direct = UNIT_LEX[unit];
  if (direct) return lex(lang, direct, unit);
  // plural English units ("servings", "boxes") → singular entry
  const low = unit.toLowerCase();
  if (UNIT_LEX[low]) return lex(lang, UNIT_LEX[low], unit);
  if (low.endsWith("s") && UNIT_LEX[low.slice(0, -1)]) return lex(lang, UNIT_LEX[low.slice(0, -1)], unit);
  if (low.endsWith("es") && UNIT_LEX[low.slice(0, -2)]) return lex(lang, UNIT_LEX[low.slice(0, -2)], unit);
  return unit;
}

/** Canned translations for the English demo's clarification answers (chef notes). */
const NOTE_EN_LEX: Record<string, Lex> = {
  "100 g of seasoning per 1 kg of galbi": { vi: "100 g gia vị cho mỗi 1 kg sườn nướng", zh: "每1公斤烤排骨用100克调料" },
  "per 1 kg: soy sauce 50 ml · sugar 20 g · garlic 10 g": {
    vi: "Mỗi 1 kg: nước tương 50 ml · đường 20 g · tỏi 10 g",
    zh: "每1公斤：酱油50毫升·白糖20克·大蒜10克",
  },
  "slice the onions about 5 mm thick": { vi: "Cắt hành tây dày khoảng 5 mm nhé.", zh: "请把洋葱切约5毫米厚。" },
  "finish before 18:00": { vi: "Xong trước 18:00 nhé.", zh: "请在18:00前完成。" },
  "do not add sugar": { vi: "Không cho đường nhé.", zh: "不要放糖。" },
  "yes, please do that": { vi: "Vâng, làm như vậy nhé.", zh: "好的，请那样做。" },
  "wash your hands at the basin next to the sink": { vi: "Rửa tay ở bồn rửa cạnh bồn rửa bát nhé.", zh: "请在水槽旁的洗手池洗手。" },
};

export function translateStorage(location: string, lang: WorkerLang): string {
  const m = location.match(/^(냉장고|냉동고|싱크대|조리대|선반|창고|워머|보온밥솥|오븐|튀김기)\s*(?:(\d+)\s*(층|번|칸))?/);
  if (m) {
    const base = lex(lang, STORAGE_LEX[m[1]], m[1]);
    if (!m[2]) return base;
    return lang === "vi" ? `${base} ngăn ${m[2]}` : `${base}第${m[2]}层`;
  }
  // English source location: "fridge shelf 2" / "freezer shelf 1" / "sink"
  const mEn = location.match(/^(fridge|freezer|sink|counter|shelf|storage|warmer|oven|fryer)(?:\s+shelf\s+(\d+))?/);
  if (mEn) {
    const base = lex(lang, STORAGE_LEX[mEn[1]], mEn[1]);
    if (!mEn[2]) return base;
    return lang === "vi" ? `${base} ngăn ${mEn[2]}` : `${base}第${mEn[2]}层`;
  }
  return translateFreeText(location, lang);
}

export const UI_TEXT: Record<WorkerLang, Record<string, string>> = {
  vi: {
    headline: "Danh sách kiểm tra của bếp trưởng",
    before: "Trước",
    safetyTitle: "CẢNH BÁO AN TOÀN",
    checklist: "Danh sách kiểm tra",
    readbackTitle: "Xác nhận hiểu (đọc lại)",
    readbackHint: "Trả lời các câu hỏi bên dưới. Nếu sai, ứng dụng sẽ giải thích lại bằng câu ngắn hơn.",
    submit: "Kiểm tra câu trả lời",
    wrongTitle: "Chưa đúng — giải thích lại",
    retry: "Thử lại",
    passed: "Đã xác nhận hiểu ✅",
    askTitle: "Hỏi bếp trưởng",
    askPlaceholder: "Viết câu hỏi bằng tiếng Việt...",
    askSend: "Gửi câu hỏi",
    answerFrom: "Trả lời của bếp trưởng",
    textOnly: "Chỉ văn bản · Chữ lớn + biểu tượng + danh sách kiểm tra (Amazon Polly không hỗ trợ tiếng Việt)",
    listen: "Nghe hướng dẫn (中文)",
    listenVi: "Nghe (giọng thiết bị · vi-VN)",
    listenFallback: "Thiết bị này không có giọng đọc tiếng Trung — hãy đọc chữ lớn bên dưới.",
    listenFallbackVi: "Thiết bị này không có giọng đọc tiếng Việt — hãy đọc chữ lớn bên dưới (Amazon Polly không hỗ trợ tiếng Việt).",
    originalKo: "Nguyên văn tiếng Hàn",
    done: "Hoàn thành",
    allDone: "Đã hoàn thành tất cả các mục ✅",
    progress: "Đã xong",
  },
  zh: {
    headline: "主厨指令清单",
    before: "截止",
    safetyTitle: "安全警告",
    checklist: "检查清单",
    readbackTitle: "复述确认（理解检查）",
    readbackHint: "请回答下面的问题。答错时，应用会用更短的句子重新说明。",
    submit: "检查答案",
    wrongTitle: "答错了 — 重新说明",
    retry: "再试一次",
    passed: "已确认理解 ✅",
    askTitle: "向主厨提问",
    askPlaceholder: "用中文写下问题...",
    askSend: "发送问题",
    answerFrom: "主厨的回答",
    textOnly: "文本支持 · 大字体 + 图标 + 检查清单",
    listen: "听指令 (中文)",
    listenFallback: "此设备没有中文语音 — 请阅读下方大字体文字。",
    originalKo: "韩文原文",
    done: "完成",
    allDone: "全部完成 ✅",
    progress: "已完成",
  },
};

export const DEMO_WORKERS: Record<WorkerLang, string> = {
  vi: "Nguyễn Văn A (demo)",
  zh: "王伟 (demo)",
};

export const QUICK_QUESTIONS: Record<WorkerLang, string[]> = {
  vi: ["Hành tây cắt dày bao nhiêu?", "Tôi có thể rửa tay ở đâu?", "Bao giờ thì xong?", "Có được cho thêm đường không?"],
  zh: ["洋葱要切多厚？", "洗手在哪里？", "几点前要完成？", "可以加糖吗？"],
};

// ---- English unit names (for English-source tasks' canonical text) ----
const EN_UNIT_WORD: Record<string, [string, string]> = {
  box: ["box", "boxes"], bag: ["bag", "bags"], pot: ["pot", "pots"], serving: ["serving", "servings"],
  piece: ["piece", "pieces"], tray: ["tray", "trays"], pack: ["pack", "packs"], cup: ["cup", "cups"],
  spoon: ["spoon", "spoons"], pinch: ["pinch", "pinches"], handful: ["handful", "handfuls"], bunch: ["bunch", "bunches"],
  bottle: ["bottle", "bottles"], can: ["can", "cans"], tub: ["tub", "tubs"], case: ["case", "cases"],
  plate: ["plate", "plates"], pan: ["pan", "pans"], bowl: ["bowl", "bowls"],
  kg: ["kg", "kg"], g: ["g", "g"], ml: ["ml", "ml"], L: ["L", "L"],
};

export function enUnitWord(unit: string | null | undefined, n = 1): string {
  if (!unit) return "";
  const pair = EN_UNIT_WORD[unit];
  if (!pair) return unit;
  return n === 1 ? pair[0] : pair[1];
}
