import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Tungg203 — Vokabelntest",
  description: "Học Flashcard & luyện đề ngẫu nhiên từ vựng tiếng Đức (A1–B2)",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">
        {children}
      </body>
    </html>
  );
}
