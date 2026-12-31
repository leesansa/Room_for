import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Room For",
  description: "같은 방이 누구의 방인지에 따라 어떻게 달라지는지 3D로 비교해 보세요.",
};

export const viewport: Viewport = { themeColor: "#fefefe" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
