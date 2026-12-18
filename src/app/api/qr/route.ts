import QRCode from "qrcode";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * GET /api/qr?task=<taskId>&lang=vi|zh — offline QR (SVG) that opens the worker screen
 * for this task on a phone. Generated on the server with the `qrcode` package — no
 * external QR service is contacted.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const task = url.searchParams.get("task") ?? "";
  const lang = url.searchParams.get("lang") === "zh" ? "zh" : "vi";
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(task)) return jsonError("bad_request", "task id가 필요합니다.", 400);

  const target = `${url.origin}/worker?task=${encodeURIComponent(task)}&lang=${lang}`;
  try {
    const svg = await QRCode.toString(target, {
      type: "svg",
      margin: 1,
      width: 320,
      errorCorrectionLevel: "M",
      color: { dark: "#1b1a17", light: "#ffffff" },
    });
    return new Response(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return jsonError("qr_failed", err instanceof Error ? err.message : String(err), 500);
  }
}
