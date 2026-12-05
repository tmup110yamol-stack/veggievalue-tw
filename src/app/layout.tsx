import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VeggieValue TW｜台灣即時菜價與營養精算",
  description:
    "串接農業部批發菜價與衛福部食藥署 TFND 廢棄率資料，精算每份 100g 可食生重批發成本與合規營養分級參考。",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#15803d",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body className="min-h-screen antialiased bg-[#f6f8f5] text-[#1c241e]">
        {children}
      </body>
    </html>
  );
}
