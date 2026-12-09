import type { Metadata } from 'next';
import 'katex/dist/katex.min.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'TwinItem — 시험지는 더 빠르게, 쌍둥이는 더 정교하게',
  description:
    'PDF·이미지 시험지 OCR부터 KaTeX 수식 편집, AI 쌍둥이 문제 생성, Word(.docx)·한글(.hwpx)·PDF 출력까지 한 번에.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <head>
        <link
          rel="stylesheet"
          as="style"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="min-h-screen bg-white text-[#172033] antialiased">
        {children}
      </body>
    </html>
  );
}
