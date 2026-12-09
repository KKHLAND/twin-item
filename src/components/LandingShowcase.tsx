'use client';

import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FileText,
  Layers,
  Megaphone,
  ScanLine,
  Sparkles,
  X,
} from 'lucide-react';

interface LandingShowcaseProps {
  onStartOcr: () => void;
  onStartTwin: () => void;
  onStartExport: () => void;
  onLoadSampleAndScroll: () => void;
}

const SHOWCASE_STEPS = [
  {
    id: 1,
    title: 'PDF·이미지 시험지 OCR',
    desc: '글자와 수식을 인식해 편집 가능한 KaTeX 문항으로 저장해요.',
  },
  {
    id: 2,
    title: '쌍둥이 시험지 만들기',
    desc: '문항별 유사 후보를 비교해 새 시험지로 바로 채택하세요.',
  },
  {
    id: 3,
    title: '정답·해설을 담아 시험지 내려받기',
    desc: '한글(.hwpx)·Word(.docx)로 내려받거나 A4 PDF로 출력할 수 있어요.',
  },
] as const;

export function LandingShowcase({
  onStartOcr,
  onStartTwin,
  onStartExport,
  onLoadSampleAndScroll,
}: LandingShowcaseProps) {
  const [noticeVisible, setNoticeVisible] = useState(true);
  const [activeShowcaseStep, setActiveShowcaseStep] = useState<1 | 2 | 3>(2);
  const [activeHeroCard, setActiveHeroCard] = useState<'ocr' | 'twin'>('ocr');

  return (
    <div className="no-print">
      {/* Top Notice Bar (Blue-rethemed PixyNote Notice Strip) */}
      {noticeVisible && (
        <div className="border-b border-[#2563eb]/15 bg-[#f0f7ff]/95">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#2563eb]/20 bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#1d4ed8]">
                <Megaphone className="h-3 w-3" />
                공지·알림
              </span>
              <p className="truncate font-semibold text-[#172033]">
                내 시험지 업로드만 하면 쌍둥이 문제부터 해설, 한글·Word 출력까지 한 번에 만들어 드립니다.
              </p>
              <span className="hidden shrink-0 text-[#667085] md:inline">2026. 12. 09.</span>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={onLoadSampleAndScroll}
                className="font-bold text-[#1d4ed8] transition hover:text-[#1e40af]"
              >
                체험 바로가기 &gt;
              </button>
              <button
                type="button"
                onClick={() => setNoticeVisible(false)}
                className="rounded p-0.5 text-[#667085] transition hover:bg-blue-100/70 hover:text-[#172033]"
                aria-label="공지 닫기"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Atmospheric Dual-Blue Mist Wrapper (Hero + Asymmetric Showcase) */}
      <div className="blue-atmosphere-bg relative isolate overflow-hidden">
        {/* Floating Event Stamp (Top-Right, matching PixyNote's signature badge) */}
        <div className="pointer-events-none mx-auto hidden max-w-[1680px] justify-end px-6 pt-5 xl:flex">
          <div className="pointer-events-auto relative -mb-28 w-[240px] rounded-[16px] border-2 border-[#1d4ed8]/85 bg-white/95 px-4 pb-3.5 pt-5 text-center shadow-[0_12px_30px_rgba(29,78,216,0.12)] backdrop-blur">
            <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#1d4ed8] px-3.5 py-1 text-[11px] font-extrabold text-white shadow-xs">
              AI OCR · 데모 즉시 체험
            </span>
            <div className="space-y-1.5 text-left text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[#eff6ff] px-2 py-0.5 text-[10px] font-bold text-[#1d4ed8]">
                  데모 모드
                </span>
                <span className="font-extrabold text-[#172033]">API 키 없이 바로 실행</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[#f0f9ff] px-2 py-0.5 text-[10px] font-bold text-[#0284c7]">
                  Gemini 연동
                </span>
                <span className="font-extrabold text-[#172033]">
                  수식·해설 <span className="text-[#1d4ed8]">자동 생성</span>
                </span>
              </div>
            </div>
            <div className="mt-2.5 border-t border-[#e3e9f1] pt-2 text-[10.5px] font-medium text-[#667085]">
              PDF · Word(.docx) · 한글(.hwpx) 지원
            </div>
          </div>
        </div>

        {/* Hero Section */}
        <section className="mx-auto max-w-[1200px] px-4 pb-8 pt-14 text-center sm:px-6 sm:pt-20">
          <div className="inline-flex items-baseline gap-1.5 text-lg font-bold leading-none tracking-[-0.035em] text-[#172033] sm:text-xl">
            <span>트윈아이템</span>
            <span className="bg-gradient-to-r from-[#1d4ed8] to-[#0284c7] bg-clip-text text-[1.45em] font-black tracking-[-0.045em] text-transparent">
              2.0
            </span>
          </div>

          <h1 className="mx-auto mt-4 max-w-[920px] text-[2.2rem] font-extrabold leading-[1.2] tracking-[-0.045em] text-[#172033] sm:text-5xl lg:text-[3.4rem]">
            시험지는 <span className="text-[#1d4ed8]">더 빠르게</span>, 쌍둥이는{' '}
            <span className="text-[#0284c7]">더 정교하게</span>
          </h1>

          {/* 2-Card Quick-Entry Grid (PixyNote Hero Cards in Blue) */}
          <div className="mx-auto mt-10 grid max-w-[930px] grid-cols-1 gap-4 md:grid-cols-2">
            <button
              type="button"
              onMouseEnter={() => setActiveHeroCard('ocr')}
              onClick={onStartOcr}
              className={`group grid min-h-[108px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 rounded-[1.25rem] border bg-white p-5 text-left transition-all ${
                activeHeroCard === 'ocr'
                  ? 'border-[#1d4ed8]/45 shadow-[0_12px_32px_rgba(29,78,216,0.11)]'
                  : 'border-[#e3e9f1] pixy-shadow-hero hover:border-[#1d4ed8]/40'
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#eff6ff] text-[#1d4ed8] transition group-hover:bg-[#1d4ed8] group-hover:text-white">
                <FileText className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-extrabold tracking-[-0.02em] text-[#1d4ed8]">
                  시험지 만들기
                </div>
                <p className="mt-1 truncate text-sm text-[#667085]">
                  PDF·이미지 OCR부터 새 시험지와 해설까지
                </p>
              </div>
              <ArrowRight className="h-5 w-5 text-[#1d4ed8] transition-transform group-hover:translate-x-1" />
            </button>

            <button
              type="button"
              onMouseEnter={() => setActiveHeroCard('twin')}
              onClick={onStartTwin}
              className={`group grid min-h-[108px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 rounded-[1.25rem] border bg-white p-5 text-left transition-all ${
                activeHeroCard === 'twin'
                  ? 'border-[#0284c7]/45 shadow-[0_12px_32px_rgba(2,132,199,0.12)]'
                  : 'border-[#e3e9f1] pixy-shadow-hero hover:border-[#0284c7]/40'
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#f0f9ff] text-[#0284c7] transition group-hover:bg-[#0284c7] group-hover:text-white">
                <Layers className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-extrabold tracking-[-0.02em] text-[#172033] group-hover:text-[#0284c7]">
                  쌍둥이 시험지 출제
                </div>
                <p className="mt-1 truncate text-sm text-[#667085]">
                  난이도·변형 강도별 유사 문항과 단계별 해설
                </p>
              </div>
              <ArrowRight className="h-5 w-5 text-[#0284c7] transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </section>

        {/* Asymmetric Feature Showcase Section (PixyNote 0.78fr / 1.42fr Split) */}
        <section className="mx-auto max-w-[1200px] px-4 pb-16 pt-10 sm:px-6 sm:pb-20 sm:pt-14">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[0.78fr_1.42fr] lg:gap-16">
            {/* Left Column: Copy + CTA + 3 Interactive Step Buttons */}
            <div>
              <p className="text-sm font-bold text-[#1d4ed8]">시험지 만들기</p>
              <h2 className="mt-2.5 text-[28px] font-extrabold leading-[1.35] tracking-[-0.03em] text-[#172033] sm:text-[34px]">
                시험지 OCR과
                <br />
                쌍둥이 시험지 만들기
              </h2>
              <p className="mt-4 text-[15px] leading-7 text-[#667085]">
                PDF·이미지 시험지의 글자와 수식을 인식해 웹에서 바로 편집하세요.
                수능 기출과 내신 문항에서 유사 문제를 생성해 새 시험지를 만들고,
                AI로 정답과 단계별 해설까지 한 번에 추가할 수 있어요.
              </p>

              <button
                type="button"
                onClick={onLoadSampleAndScroll}
                className="mt-6 inline-flex h-12 items-center gap-2 rounded-[10px] bg-[#1d4ed8] px-5 text-sm font-bold text-white shadow-[0_6px_20px_rgba(29,78,216,0.25)] transition hover:bg-[#1e40af]"
              >
                <FileText className="h-4 w-4" />
                내 시험지로 시작하기
                <ArrowRight className="h-4 w-4" />
              </button>

              {/* 3 Interactive Step List */}
              <div className="mt-8 space-y-2">
                {SHOWCASE_STEPS.map((item) => {
                  const isActive = activeShowcaseStep === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveShowcaseStep(item.id)}
                      className={`flex w-full items-start gap-3 rounded-xl px-4 py-3.5 text-left transition ${
                        isActive
                          ? 'border border-[#e3e9f1] bg-white/90 shadow-xs'
                          : 'border border-transparent hover:bg-white/55'
                      }`}
                    >
                      <span
                        className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white transition ${
                          isActive ? 'bg-[#1d4ed8]' : 'bg-[#60a5fa]'
                        }`}
                      >
                        {item.id}
                      </span>
                      <div>
                        <div className="text-sm font-bold text-[#172033]">{item.title}</div>
                        <p className="mt-0.5 text-xs leading-5 text-[#667085]">{item.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Elevated White Preview Card */}
            <div className="rounded-[16px] border border-[#e3e9f1] bg-white p-4 pixy-shadow-lg">
              <div className="rounded-[12px] bg-[#f4f7fb] p-5 sm:p-6">
                {activeShowcaseStep === 1 && (
                  <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#e3e9f1] bg-white p-4 shadow-xs">
                      <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-[#667085]">
                        <span>원본 시험지 스캔</span>
                        <span className="rounded bg-[#eff6ff] px-2 py-0.5 text-[#1d4ed8]">
                          영역 4개 감지
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        <div className="rounded-lg border-2 border-[#1d4ed8] bg-[#eff6ff]/60 p-3">
                          <span className="inline-block rounded bg-[#1d4ed8] px-1.5 py-0.5 text-[10px] font-bold text-white">
                            1번
                          </span>
                          <p className="mt-1.5 font-mono text-[11px] text-[#172033]">
                            (∛2)⁶ × 2⁻¹ + log₂ 8 = ?
                          </p>
                        </div>
                        <div className="rounded-lg border border-[#93c5fd] bg-white p-3">
                          <span className="inline-block rounded bg-[#0284c7] px-1.5 py-0.5 text-[10px] font-bold text-white">
                            2번
                          </span>
                          <p className="mt-1.5 font-mono text-[11px] text-[#667085]">
                            f(x) = x³ - 3x² + 2x + 5 ...
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="space-y-3 text-center sm:text-left">
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#eff6ff] px-3 py-1 text-xs font-bold text-[#1d4ed8]">
                        <ScanLine className="h-3.5 w-3.5" />
                        정밀 수식 OCR
                      </div>
                      <h3 className="text-xl font-extrabold leading-snug text-[#172033]">
                        복잡한 분수·적분·로그도
                        <br />
                        KaTeX 수식으로 즉시 변환
                      </h3>
                      <p className="text-xs leading-relaxed text-[#667085]">
                        8방향 핸들로 문항 영역을 미세 조정하고 클릭 한 번으로 발문·보기·선택지를
                        구조화합니다.
                      </p>
                      <button
                        type="button"
                        onClick={onStartOcr}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#1d4ed8] hover:underline"
                      >
                        OCR 스튜디오 바로 열기 <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {activeShowcaseStep === 2 && (
                  <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#e3e9f1] bg-white p-4 shadow-xs">
                      <div className="mb-2 text-[11px] font-bold text-[#667085]">원본 시험지</div>
                      <div className="space-y-2 rounded-lg border border-slate-200 bg-[#fafbfc] p-3 text-xs">
                        <div className="font-bold text-[#172033]">
                          2. 함수 f(x) = x³ - 3x² + 2x + 5
                        </div>
                        <p className="text-[11px] text-[#667085]">
                          점 (2, 5)에서의 접선의 기울기는? [3점]
                        </p>
                        <div className="pt-1 text-[11px] font-semibold text-[#1d4ed8]">
                          정답: ② (2)
                        </div>
                      </div>
                      <div className="my-2 flex justify-center">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#eff6ff] px-2.5 py-0.5 text-[10px] font-bold text-[#1d4ed8]">
                          <Sparkles className="h-3 w-3" />
                          AI 쌍둥이 변형
                        </span>
                      </div>
                      <div className="space-y-2 rounded-lg border border-[#0284c7]/40 bg-[#f0f9ff]/60 p-3 text-xs">
                        <div className="font-bold text-[#0369a1]">
                          2. 함수 f(x) = x³ - 4x² + 5x + 1
                        </div>
                        <p className="text-[11px] text-[#475467]">
                          점 (2, 3)에서의 접선의 기울기는? [3점]
                        </p>
                        <div className="pt-1 text-[11px] font-semibold text-[#0284c7]">
                          검산 정답: ① (1) · 단계별 해설 포함
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3 text-center sm:text-left">
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#f0f9ff] px-3 py-1 text-xs font-bold text-[#0284c7]">
                        <Layers className="h-3.5 w-3.5" />
                        쌍둥이 시험지 생성
                      </div>
                      <h3 className="text-xl font-extrabold leading-snug text-[#172033]">
                        시험지 전체를 한 번에
                        <br />
                        쌍둥이 시험지로
                      </h3>
                      <p className="text-xs leading-relaxed text-[#667085]">
                        숫자 변형 · 조건 변형 · 심화 · 기초 4가지 강도로 문항별 다중 후보를 비교하고
                        원클릭 채택하세요.
                      </p>
                      <button
                        type="button"
                        onClick={onStartTwin}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#0284c7] hover:underline"
                      >
                        쌍둥이 스튜디오 이동 <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {activeShowcaseStep === 3 && (
                  <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#e3e9f1] bg-white p-4 shadow-xs">
                      <div className="border-b-2 border-[#172033] pb-2 text-center">
                        <div className="text-[10px] text-[#667085]">2026학년도 모의평가</div>
                        <div className="text-sm font-black tracking-[0.2em] text-[#172033]">
                          수 학 영 역
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-3 divide-x divide-slate-200 text-[10px] text-[#475467]">
                        <div className="space-y-1.5">
                          <div className="font-bold text-[#172033]">1. 지수·로그 [2점]</div>
                          <div className="h-2 w-4/5 rounded bg-slate-200" />
                          <div className="h-2 w-3/5 rounded bg-slate-100" />
                        </div>
                        <div className="space-y-1.5 pl-3">
                          <div className="font-bold text-[#172033]">3. 삼차함수 [4점]</div>
                          <div className="rounded border border-slate-300 p-1 text-center text-[9px]">
                            &lt; 보기 &gt;
                          </div>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-1.5 border-t border-slate-100 pt-2.5">
                        <span className="rounded bg-[#eff6ff] px-2 py-0.5 text-[10px] font-bold text-[#1d4ed8]">
                          A4 PDF
                        </span>
                        <span className="rounded bg-[#f0f9ff] px-2 py-0.5 text-[10px] font-bold text-[#0284c7]">
                          Word .docx
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#172033]">
                          한글 .hwpx
                        </span>
                      </div>
                    </div>

                    <div className="space-y-3 text-center sm:text-left">
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#eff6ff] px-3 py-1 text-xs font-bold text-[#1d4ed8]">
                        <FileCheck2 className="h-3.5 w-3.5" />
                        자동 조판 · 다중 출력
                      </div>
                      <h3 className="text-xl font-extrabold leading-snug text-[#172033]">
                        수능 2단 · 내신 1단 조판과
                        <br />
                        빠른 정답표 · 해설지까지
                      </h3>
                      <div className="space-y-1 text-xs text-[#667085]">
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#1d4ed8]" />
                          브라우저 즉시 A4 PDF 인쇄
                        </div>
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#0284c7]" />
                          Word(.docx) 및 한글(.hwpx) 다운로드
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onStartExport}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#1d4ed8] hover:underline"
                      >
                        조판·내보내기 열기 <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
