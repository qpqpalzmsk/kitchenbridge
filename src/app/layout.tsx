import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KitchenBridge — 번역은 전달한다. 이해됐는지 확인한다.",
  description:
    "한국어 주방 지시를 외국인 조리·홀 근로자의 모국어 체크리스트로 바꾸고, 되읽기로 이해를 확인하며, 수량·단위·안전 위험의 어긋남을 발송 전에 차단하는 주방 교대 소통 앱. AWS Amplify Your Ideas #workplace-efficiency.",
  applicationName: "KitchenBridge",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f5f2ea",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
