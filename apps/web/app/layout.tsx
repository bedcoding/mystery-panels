import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Mystery Panels: 닫힌 기록실의 17분",
    template: "%s | Mystery Panels",
  },
  description:
    "웹툰을 읽듯 현장을 조사하고 증언의 모순을 추적하는 인터랙티브 미스터리 데모.",
  applicationName: "Mystery Panels",
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#ef2b2d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
