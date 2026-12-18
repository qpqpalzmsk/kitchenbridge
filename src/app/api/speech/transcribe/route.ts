import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * POST /api/speech/transcribe — Korean voice input (Amazon Transcribe).
 *
 * Voice is a convenience in KitchenBridge: text input is ALWAYS available, and the demo
 * scenarios ship as text. The full Transcribe job flow (S3 upload → StartTranscriptionJob →
 * poll → transcript) is wired in Week 3 of the roadmap; until AWS credentials exist this
 * route answers 501 with guidance so the UI falls back to the text editor.
 */
export async function POST() {
  if (!process.env.TRANSCRIBE_REGION) {
    return jsonError(
      "transcribe_not_configured",
      "음성 인식(Amazon Transcribe)은 아직 연결되지 않았습니다. 텍스트 입력을 사용해 주세요.",
      501,
      { fallback: "text_input" },
    );
  }
  return jsonError(
    "transcribe_pipeline_pending",
    "Transcribe 리전은 설정됐지만 S3 버킷 업로드·작업 폴링 단계가 아직 배선되지 않았습니다. 텍스트 입력을 사용해 주세요.",
    501,
    { fallback: "text_input" },
  );
}
