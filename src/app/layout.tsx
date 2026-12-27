import type { Metadata } from "next";
import "./globals.css";

const url = "https://tungg203-deutsch.vercel.app/";
const title = "Tungg203 Deutsch – Học và luyện từ vựng tiếng Đức A1–B2";
const description = "Ôn từ vựng tiếng Đức A1–B2 bằng flashcard, luyện dịch Đức–Việt và điền từ vào câu. Tra nghĩa, nghe phát âm và kiểm tra ngữ pháp trên Tungg203.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: {
    type: "website", url, title, description,
    siteName: "Tungg203 Deutsch", locale: "vi_VN",
    images: [new URL("berlin.png", url)],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "Tungg203 Deutsch",
          alternateName: "Tungg203",
          url,
          inLanguage: "vi",
        }) }} />
        {children}
      </body>
    </html>
  );
}
