'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FilePenLine,
  FolderUp,
  Layers,
  Printer,
  ScanLine,
  Settings,
  Sparkles,
} from 'lucide-react';
import { SettingsModal } from '@/components/SettingsModal';
import { Step1UploadOcr } from '@/components/Step1UploadOcr';
import { Step2QuestionEditor } from '@/components/Step2QuestionEditor';
import { Step3TwinStudio } from '@/components/Step3TwinStudio';
import { Step4ExamExport } from '@/components/Step4ExamExport';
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
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 1, title: '시험지 업로드 & OCR', subtitle: '영역 감지·수식 추출', icon: ScanLine },
  { id: 2, title: '문항·수식 에디터', subtitle: 'KaTeX·AI 해설', icon: FilePenLine },
  { id: 3, title: '쌍둥이 출제 스튜디오', subtitle: '유사 변형·후보 비교', icon: Layers },
  { id: 4, title: '조판 & 내보내기', subtitle: 'PDF·Word·한글', icon: Printer },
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
      // Ignore storage access failures in private browsing modes
    }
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
      setStep(2);
      notify(`백업 파일(${snapshot.questions.length}문항)을 불러왔습니다.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'JSON 불러오기 실패', 'error');
    }
  };

  const twinCount = Object.values(twins).filter((p) => p.candidates.length > 0).length;

  return (
    <div className="min-h-screen bg-[#fafbfc]">
      {/* Studio Top Navigation Bar */}
      <header className="no-print sticky top-0 z-40 border-b border-[#e3e9f1] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#be1e2e] text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-black tracking-tight text-[#172033]">
                  twin-item
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    aiSettings.demoMode
                      ? 'bg-[#fbf2f3] text-[#be1e2e]'
                      : 'bg-[#f1f5fd] text-[#2f68c5]'
                  }`}
                >
                  {aiSettings.demoMode ? 'DEMO MODE' : aiSettings.model}
                </span>
              </div>
              <p className="text-[11px] text-[#667085]">
                시험지 하나로, 쌍둥이 문제부터 해설까지
              </p>
            </div>
          </div>

          {/* 4-Step Progress Stepper */}
          <nav aria-label="작업 단계" className="flex items-center gap-1 overflow-x-auto">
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
                  className={`flex shrink-0 items-center gap-2 rounded-[10px] px-3 py-2 text-left transition ${
                    isActive
                      ? 'bg-[#172033] text-white shadow-xs'
                      : 'text-[#667085] hover:bg-slate-100 hover:text-[#172033]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <div className="hidden sm:block">
                    <div className="flex items-center gap-1.5 text-xs font-bold leading-none">
                      <span>
                        {s.id}. {s.title}
                      </span>
                      {badge !== null && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                            isActive
                              ? 'bg-[#be1e2e] text-white'
                              : 'bg-[#fbf2f3] text-[#be1e2e]'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="text-xs font-bold sm:hidden">{s.id}단계</span>
                </button>
              );
            })}
          </nav>

          {/* Right Utilities */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#e3e9f1] bg-white px-3 py-2 text-xs font-semibold text-[#475467] transition hover:bg-slate-50 hover:text-[#172033]"
            >
              <FolderUp className="h-3.5 w-3.5" />
              <span className="hidden md:inline">백업 열기</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#e3e9f1] bg-white px-3 py-2 text-xs font-semibold text-[#172033] transition hover:border-[#2f68c5] hover:bg-[#f1f5fd] hover:text-[#2f68c5]"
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

      {/* Active Workspace Step */}
      <main className="pb-12">
        {step === 1 && (
          <Step1UploadOcr
            pages={pages}
            setPages={setPages}
            questions={questions}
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
                ? 'bg-[#be1e2e]'
                : t.tone === 'success'
                  ? 'bg-[#172033]'
                  : 'bg-[#2f68c5]'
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
