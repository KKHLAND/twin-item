import type { Metadata } from 'next';
import 'katex/dist/katex.min.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'twin-item — 시험지 하나로, 쌍둥이 문제부터 해설까지',
  description:
    'AI Exam OCR, KaTeX Math Editor, Twin Question Generator & Multi-Format Exam Paper Exporter (PDF / DOCX / HWPX)',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-[#fafbfc] text-[#172033] antialiased">
        {children}
      </body>
    </html>
  );
}
