import { jsonError, jsonOk, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

interface Body {
  text?: string;
  lang?: string;
}

/**
 * POST /api/speech/polly — listening support.
 *  * Chinese (zh): Amazon Polly (cmn-CN, voice Zhiyu) when POLLY_REGION/AWS_REGION is configured.
 *  * Vietnamese (vi): NOT supported — Amazon Polly has no Vietnamese voice. The UI is
 *    text + icon + checklist only; this route refuses vi explicitly.
 * When Polly is not configured the route answers 503 { fallback: "web_speech" } and the
 * browser falls back to the Web Speech API (zh-CN) — or shows a large-text notice.
 */
export async function POST(req: Request) {
  const body = await readJson<Body>(req);
  const text = (body.text ?? "").trim();
  const lang = body.lang === "zh" ? "zh" : body.lang === "vi" ? "vi" : "";
  if (!text) return jsonError("bad_request", "text가 필요합니다.", 400);

  if (lang === "vi") {
    return jsonError(
      "polly_vi_unsupported",
      "Amazon Polly는 베트남어를 지원하지 않습니다. 베트남어는 텍스트·아이콘·체크리스트 전용입니다.",
      400,
    );
  }
  if (lang !== "zh") return jsonError("bad_request", "지원 언어는 zh(중국어)입니다.", 400);

  // Only POLLY_REGION turns Polly on — AWS_REGION is always set on Lambda/Amplify
  // and would otherwise make it look configured even when Polly was never enabled.
  const region = process.env.POLLY_REGION;
  if (!region) {
    return jsonError("polly_not_configured", "Polly가 아직 연결되지 않았습니다. 브라우저 Web Speech로 대체합니다.", 503, {
      fallback: "web_speech",
    });
  }

  try {
    const { PollyClient, SynthesizeSpeechCommand } = await import("@aws-sdk/client-polly");
    const client = new PollyClient({ region });
    const res = await client.send(
      new SynthesizeSpeechCommand({
        Text: text.slice(0, 2500),
        LanguageCode: "cmn-CN",
        VoiceId: (process.env.POLLY_ZH_VOICE ?? "Zhiyu") as never,
        Engine: ((process.env.POLLY_ENGINE as "neural" | "standard" | undefined) ?? "neural") as never,
        OutputFormat: "mp3",
      }),
    );
    const bytes = res.AudioStream ? await res.AudioStream.transformToByteArray() : null;
    if (!bytes || !bytes.length) return jsonError("polly_empty", "Polly 오디오가 비어 있습니다.", 502);
    const base64 = Buffer.from(bytes).toString("base64");
    return jsonOk({ audio_base64: base64, content_type: "audio/mpeg", voice: process.env.POLLY_ZH_VOICE ?? "Zhiyu" });
  } catch (err) {
    console.error("[polly] SynthesizeSpeech failed:", err instanceof Error ? err.message : String(err));
    return jsonError("polly_failed", "Polly 합성에 실패했습니다. 브라우저 Web Speech로 대체합니다.", 502, {
      fallback: "web_speech",
    });
  }
}
