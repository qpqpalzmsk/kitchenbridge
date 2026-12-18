import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { UiProvider } from "@/lib/ui-i18n";
import { normalizeUiLang, UI_COOKIE, type UiLang } from "@/lib/ui-lang";
import "./globals.css";

export const metadata: Metadata = {
  title: "KitchenBridge — Translation delivers. KitchenBridge verifies understanding.",
  description:
    "Turns Korean kitchen instructions into mother-tongue checklists for foreign cooks and floor staff, confirms understanding with a read-back, and blocks ambiguous units, times and allergy conflicts before anything is sent. AWS Amplify Your Ideas #workplace-efficiency.",
  applicationName: "KitchenBridge",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f5f2ea",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  const cookieLang = normalizeUiLang(store.get(UI_COOKIE)?.value);
  const lang: UiLang = cookieLang ?? "en";
  return (
    <html lang={lang}>
      <body>
        <UiProvider initialLang={lang}>{children}</UiProvider>
      </body>
    </html>
  );
}
