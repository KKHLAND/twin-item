'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FilePenLine,
  FileText,
  FolderUp,
  Layers,
  Printer,
  ScanLine,
  Settings,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { LandingShowcase } from '@/components/LandingShowcase';
import { SettingsModal } from '@/components/SettingsModal';
import { Step1UploadOcr } from '@/components/Step1UploadOcr';
import { Step2QuestionEditor } from '@/components/Step2QuestionEditor';
import { Step3TwinStudio } from '@/components/Step3TwinStudio';
import { Step4ExamExport } from '@/components/Step4ExamExport';
import { generateSampleExamPage } from '@/lib/canvas-utils';
import { parseProjectJson } from '@/lib/exporters';
import {
  DEFAULT_EXAM_METADATA,
  type AISettings,
  type ExamMetadata,
  type ExamPage,
  type ExamQuestion,
  type PageRegion,
  type TwinPair,
} from '@/types/exam';

type StudioStep = 1 | 2 | 3 | 4;

interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'error';
}

const STORAGE_KEY = 'twin-item.ai-settings.v1';

const STEPS: Array<{
  id: StudioStep;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 1, title: '시험지 OCR', icon: ScanLine },
  { id: 2, title: '문항·수식 에디터', icon: FilePenLine },
  { id: 3, title: '쌍둥이 출제', icon: Layers },
  { id: 4, title: '조판·내보내기', icon: Printer },
];

export function TwinItemStudio() {
  const [step, setStep] = useState<StudioStep>(1);
  const [pages, setPages] = useState<ExamPage[]>([]);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [twins, setTwins] = useState<Record<string, TwinPair>>({});
  const [metadata, setMetadata] = useState<ExamMetadata>(DEFAULT_EXAM_METADATA);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiSettings, setAiSettings] = useState<AISettings>({
    apiKey: '',
    model: 'gemini-4-hydrogen',
    demoMode: true,
    rememberKey: false,
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const studioAnchorRef = useRef<HTMLDivElement | null>(null);
  const sampleLoadedRef = useRef(false);

  // Restore saved AI preferences
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<AISettings>;
        setAiSettings((prev) => ({
          ...prev,
          apiKey: parsed.rememberKey ? parsed.apiKey ?? '' : '',
          model: parsed.model || prev.model,
          demoMode: typeof parsed.demoMode === 'boolean' ? parsed.demoMode : prev.demoMode,
          rememberKey: Boolean(parsed.rememberKey),
        }));
      }
    } catch {
      // Ignore storage access failures in private browsing
    }
  }, []);

  // Auto-preload the sample CSAT exam on mount (matching PixyNote's instant tutorial PDF demo)
  useEffect(() => {
    if (sampleLoadedRef.current) return;
    sampleLoadedRef.current = true;
    void generateSampleExamPage()
      .then((samplePage) => {
        setPages((prev) => (prev.length === 0 ? [samplePage] : prev));
      })
      .catch(() => {
        // Ignore if canvas unavailable
      });
  }, []);

  const notify = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'info') => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const scrollToStudio = useCallback((targetStep?: StudioStep) => {
    if (targetStep) setStep(targetStep);
    requestAnimationFrame(() => {
      studioAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const handleLoadSampleAndScroll = useCallback(async () => {
    try {
      if (pages.length === 0) {
        const samplePage = await generateSampleExamPage();
        setPages([samplePage]);
      }
      scrollToStudio(1);
    } catch {
      scrollToStudio(1);
    }
  }, [pages.length, scrollToStudio]);

  const handleSaveSettings = (next: AISettings) => {
    setAiSettings(next);
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          apiKey: next.rememberKey ? next.apiKey : '',
          model: next.model,
          demoMode: next.demoMode,
          rememberKey: next.rememberKey,
        })
      );
    } catch {
      // Ignore storage quota issues
    }
    notify(
      next.demoMode
        ? '데모 모드로 전환했습니다.'
        : `Gemini 모델(${next.model}) 설정을 저장했습니다.`,
      'success'
    );
  };

  const handleUpsertQuestionFromRegion = useCallback(
    (
      region: PageRegion,
      data: Omit<ExamQuestion, 'id' | 'pageIndex' | 'regionId' | 'sourceImageUrl'>
    ) => {
      setQuestions((prev) => {
        const existingIdx = prev.findIndex((q) => q.regionId === region.id);
        const merged: ExamQuestion = {
          ...data,
          id: existingIdx >= 0 ? prev[existingIdx].id : `q-${region.id}`,
          pageIndex: region.pageIndex,
          regionId: region.id,
          sourceImageUrl: region.croppedDataUrl,
        };
        if (existingIdx >= 0) {
          const next = [...prev];
          next[existingIdx] = merged;
          return next;
        }
        return [...prev, merged].sort((a, b) => a.number - b.number);
      });
    },
    []
  );

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const snapshot = parseProjectJson(text);
      setMetadata(snapshot.metadata);
      setQuestions(snapshot.questions);
      setTwins(snapshot.twins);
      scrollToStudio(2);
      notify(`백업 파일(${snapshot.questions.length}문항)을 불러왔습니다.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'JSON 불러오기 실패', 'error');
    }
  };

  const twinCount = Object.values(twins).filter((p) => p.candidates.length > 0).length;

  return (
    <div className="min-h-screen bg-white text-[#172033]">
      {/* PixyNote-style Sticky Translucent Header (68px) */}
      <header className="no-print sticky top-0 z-40 h-[68px] border-b border-[#e3e9f1]/70 bg-white/[0.88] backdrop-blur-[14px]">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
          {/* Stylized Brand Wordmark (Blue TwinItem inspired by PixyNote logo) */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-baseline gap-0.5 text-left"
          >
            <span className="text-[22px] font-black tracking-[-0.04em] text-[#1d4ed8]">
              Twin
            </span>
            <span className="text-[19px] font-extrabold tracking-[-0.03em] text-[#0284c7]">
              Item
            </span>
            <span className="ml-1.5 hidden rounded-full bg-[#eff6ff] px-2 py-0.5 text-[10px] font-bold text-[#1d4ed8] sm:inline">
              {aiSettings.demoMode ? 'DEMO' : 'AI'}
            </span>
          </button>

          {/* Center Nav Links (PixyNote clean nav bar) */}
          <nav aria-label="주요 메뉴" className="hidden items-center gap-1 md:flex">
            {STEPS.map((s) => {
              const isActive = step === s.id;
              const badge =
                s.id === 1 && pages.length > 0
                  ? pages.length
                  : s.id === 2 && questions.length > 0
                    ? questions.length
                    : s.id === 3 && twinCount > 0
                      ? twinCount
                      : null;

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => scrollToStudio(s.id)}
                  className={`inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition ${
                    isActive
                      ? 'bg-[#eff6ff] text-[#1d4ed8]'
                      : 'text-[#172033] hover:bg-[#fafbfc] hover:text-[#1d4ed8]'
                  }`}
                >
                  <span>{s.title}</span>
                  {badge !== null && (
                    <span className="rounded-full bg-[#1d4ed8] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
            <a
              href="#service-values"
              className="inline-flex h-11 items-center rounded-lg px-3 text-sm font-semibold text-[#172033] transition hover:bg-[#fafbfc] hover:text-[#1d4ed8]"
            >
              가이드
            </a>
          </nav>

          {/* Right Utilities */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-[#667085] transition hover:bg-[#fafbfc] hover:text-[#172033]"
            >
              <FolderUp className="h-4 w-4" />
              <span className="hidden sm:inline">백업 열기</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[#e3e9f1] bg-white px-3.5 text-xs font-bold text-[#172033] transition hover:border-[#1d4ed8] hover:bg-[#eff6ff] hover:text-[#1d4ed8]"
            >
              <Settings className="h-3.5 w-3.5" />
              AI 설정
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                void handleImportJson(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      </header>

      {/* PixyNote-style Landing Hero + Feature Showcase */}
      <LandingShowcase
        onStartOcr={() => scrollToStudio(1)}
        onStartTwin={() => scrollToStudio(3)}
        onStartExport={() => scrollToStudio(4)}
        onLoadSampleAndScroll={() => void handleLoadSampleAndScroll()}
      />

      {/* Interactive 4-Step Studio Workbench Anchor */}
      <div
        ref={studioAnchorRef}
        className="scroll-mt-20 border-t border-[#e3e9f1]/80 bg-[#fafbfc] pb-14 pt-6"
      >
        {/* Clean Pill Segmented Stepper */}
        <div className="no-print mx-auto mb-2 max-w-[1320px] px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {STEPS.map((s) => {
              const Icon = s.icon;
              const isActive = step === s.id;
              const badge =
                s.id === 1 && pages.length > 0
                  ? pages.length
                  : s.id === 2 && questions.length > 0
                    ? questions.length
                    : s.id === 3 && twinCount > 0
                      ? twinCount
                      : null;

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStep(s.id)}
                  className={`inline-flex items-center gap-2 rounded-[10px] border px-4 py-2.5 text-xs font-bold transition ${
                    isActive
                      ? 'border-[#1d4ed8] bg-[#1d4ed8] text-white shadow-[0_6px_18px_rgba(29,78,216,0.22)]'
                      : 'border-[#e3e9f1] bg-white text-[#667085] hover:border-[#93c5fd] hover:text-[#1d4ed8]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>
                    {s.id}. {s.title}
                  </span>
                  {badge !== null && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-[#eff6ff] text-[#1d4ed8]'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Step View */}
        <main>
          {step === 1 && (
            <Step1UploadOcr
              pages={pages}
              setPages={setPages}
              questions={questions}
              setQuestions={setQuestions}
              aiSettings={aiSettings}
              onUpsertQuestionFromRegion={handleUpsertQuestionFromRegion}
              onGoNext={() => setStep(2)}
              notify={notify}
            />
          )}
          {step === 2 && (
            <Step2QuestionEditor
              questions={questions}
              setQuestions={setQuestions}
              aiSettings={aiSettings}
              onGoNext={() => setStep(3)}
              notify={notify}
            />
          )}
          {step === 3 && (
            <Step3TwinStudio
              questions={questions}
              twins={twins}
              setTwins={setTwins}
              aiSettings={aiSettings}
              onGoNext={() => setStep(4)}
              notify={notify}
            />
          )}
          {step === 4 && (
            <Step4ExamExport
              metadata={metadata}
              setMetadata={setMetadata}
              questions={questions}
              twins={twins}
              notify={notify}
            />
          )}
        </main>
      </div>

      {/* PixyNote-style 3-Column Service Value Cards */}
      <section id="service-values" className="no-print border-t border-[#e3e9f1] bg-white py-14 sm:py-16">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-5 px-4 sm:px-6 md:grid-cols-3">
          <div className="flex items-start gap-4 rounded-[16px] border border-[#e3e9f1] bg-white p-5 pixy-shadow-sm">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#eff6ff] text-[#1d4ed8]">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#172033]">빠른 시험지 제작</h2>
              <p className="mt-1.5 text-sm leading-6 text-[#667085]">
                PDF·이미지 OCR부터 KaTeX 수식 편집, 2단 자동 조판까지 한 작업공간에서 빠르게
                완성합니다.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4 rounded-[16px] border border-[#e3e9f1] bg-white p-5 pixy-shadow-sm">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#f0f9ff] text-[#0284c7]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#172033]">정교한 쌍둥이 변형</h2>
              <p className="mt-1.5 text-sm leading-6 text-[#667085]">
                숫자·조건·심화·기초 변형과 다중 후보 비교로 수준별 맞춤형 쌍둥이 시험지를
                생성합니다.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4 rounded-[16px] border border-[#e3e9f1] bg-white p-5 pixy-shadow-sm">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#eef2ff] text-[#3b82f6]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#172033]">안전한 로컬·표준 출력</h2>
              <p className="mt-1.5 text-sm leading-6 text-[#667085]">
                Word(.docx), 한글(.hwpx), A4 PDF 및 JSON 백업을 지원하며 문항 데이터를 안전하게
                다룹니다.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* PixyNote-style Dark Navy CTA Banner */}
      <section className="no-print bg-white pb-16 sm:pb-20">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-7 rounded-[20px] bg-[#1e3354] px-8 py-10 text-white pixy-shadow-lg lg:flex-row lg:items-center lg:px-10 lg:py-11">
            <div>
              <h2 className="text-2xl font-extrabold leading-tight tracking-[-0.025em] sm:text-3xl">
                시험지 OCR부터 쌍둥이 출제·해설까지,
                <br />
                TwinItem에서 한 번에 연결하세요
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => scrollToStudio(3)}
                className="inline-flex h-14 items-center gap-2 rounded-[10px] bg-white px-6 text-sm font-extrabold text-[#1d4ed8] shadow-xs transition hover:bg-[#eff6ff]"
              >
                <Layers className="h-4 w-4" />
                쌍둥이 시험지 만들기
              </button>
              <button
                type="button"
                onClick={() => void handleLoadSampleAndScroll()}
                className="inline-flex h-14 items-center gap-2 rounded-[10px] bg-[#2563eb] px-6 text-sm font-extrabold text-white shadow-xs transition hover:bg-[#1d4ed8]"
              >
                <FileText className="h-4 w-4" />
                시험지 만들기
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* PixyNote-style Dark Midnight Footer */}
      <footer className="no-print bg-[#131d31] text-white">
        <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-baseline gap-0.5">
              <span className="text-xl font-black tracking-[-0.04em] text-white">Twin</span>
              <span className="text-lg font-extrabold tracking-[-0.03em] text-[#60a5fa]">
                Item
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-300">
              <button
                type="button"
                onClick={() => scrollToStudio(1)}
                className="transition hover:text-white"
              >
                시험지 OCR
              </button>
              <button
                type="button"
                onClick={() => scrollToStudio(2)}
                className="transition hover:text-white"
              >
                문항·수식 에디터
              </button>
              <button
                type="button"
                onClick={() => scrollToStudio(3)}
                className="transition hover:text-white"
              >
                쌍둥이 출제
              </button>
              <button
                type="button"
                onClick={() => scrollToStudio(4)}
                className="transition hover:text-white"
              >
                PDF·DOCX·HWPX 출력
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="transition hover:text-white"
              >
                AI 엔진 설정
              </button>
            </div>
          </div>

          <div className="my-7 border-t border-white/10" />

          <div className="flex flex-col justify-between gap-4 text-xs text-slate-400 sm:flex-row sm:items-center">
            <div>
              <p className="font-bold text-slate-200">TwinItem AI Exam Studio</p>
              <p className="mt-1">
                Next.js 15 · React 19 · Tailwind CSS · KaTeX · Google Gemini API · DOCX / HWPX
              </p>
            </div>
            <a
              href="https://github.com/KKHLAND/twin-item"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-[#60a5fa] hover:text-white"
            >
              <span>GitHub</span>
              <span className="text-[#93c5fd]">KKHLAND/twin-item</span>
            </a>
          </div>
        </div>
      </footer>

      {/* AI Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        settings={aiSettings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />

      {/* Toast Notifications */}
      <div className="no-print pointer-events-none fixed bottom-5 right-5 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2 rounded-[12px] px-4 py-2.5 text-xs font-semibold text-white shadow-lg ${
              t.tone === 'error'
                ? 'bg-rose-700'
                : t.tone === 'success'
                  ? 'bg-[#1e3354]'
                  : 'bg-[#1d4ed8]'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
