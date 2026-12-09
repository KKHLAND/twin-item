'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  PlugZap,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { AISettings } from '@/types/exam';

interface SettingsModalProps {
  open: boolean;
  settings: AISettings;
  onClose: () => void;
  onSave: (next: AISettings) => void;
}

interface ModelPreset {
  id: string;
  label: string;
  tag: string;
  group: 'Gemini 4 (최신)' | 'Gemini 3.x (고속)' | '최신 별칭 · 2.5';
  desc: string;
}

interface ConnectionTestResult {
  ok: boolean;
  message: string;
  detail?: string;
}

const MODEL_PRESETS: ModelPreset[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    tag: '추천 · 기본',
    group: 'Gemini 4 (최신)',
    desc: '빠르고 안정적인 멀티모달 OCR·쌍둥이 출제 기본 모델',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    tag: '고정밀',
    group: 'Gemini 4 (최신)',
    desc: '복잡한 수식 해석·고난도 변형 추론에 최적화',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    tag: '최상위',
    group: 'Gemini 4 (최신)',
    desc: '심화·킬러 문항 출제 및 정밀 검산용 최고 성능 모델',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    tag: '초고속',
    group: 'Gemini 3.x (고속)',
    desc: '빠른 페이지 일괄 OCR 및 대량 변형 처리',
  },
  {
    id: 'gemini-3.5-flash',
    label: 'Gemini 3.5 Flash',
    tag: '균형형',
    group: 'Gemini 3.x (고속)',
    desc: '속도와 품질의 균형이 뛰어난 멀티모달 모델',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    tag: '경량',
    group: 'Gemini 3.x (고속)',
    desc: '저비용·초경량 텍스트/힌트 빠른 생성',
  },
  {
    id: 'gemini-flash-latest',
    label: 'gemini-flash-latest',
    tag: '자동 최신',
    group: '최신 별칭 · 2.5',
    desc: '항상 최신 Flash 안정화 버전을 자동 연결',
  },
  {
    id: 'gemini-pro-latest',
    label: 'gemini-pro-latest',
    tag: '자동 최신',
    group: '최신 별칭 · 2.5',
    desc: '항상 최신 Pro 추론 버전을 자동 연결',
  },
  {
    id: 'gemini-2.5-pro',
    label: 'Gemini 2.5 Pro',
    tag: '안정',
    group: '최신 별칭 · 2.5',
    desc: '검증된 2.5 세대 고성능 수학·과학 추론 모델',
  },
  {
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    tag: '안정',
    group: '최신 별칭 · 2.5',
    desc: '무료/저비용 티어에서 널리 지원되는 안정형 모델',
  },
];

const MODEL_GROUPS: Array<ModelPreset['group']> = [
  'Gemini 4 (최신)',
  'Gemini 3.x (고속)',
  '최신 별칭 · 2.5',
];

export function SettingsModal({ open, settings, onClose, onSave }: SettingsModalProps) {
  const [draft, setDraft] = useState<AISettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(settings);
      setTestResult(null);
    }
  }, [open, settings]);

  if (!open) return null;

  const handleTestConnection = async () => {
    const modelToTest = draft.model.trim() || 'gemini-4-hydrogen';
    setTesting(true);
    setTestResult(null);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (draft.apiKey.trim()) {
        headers['x-gemini-api-key'] = draft.apiKey.trim();
      }

      const res = await fetch('/api/test-connection', {
        method: 'POST',
        headers,
        body: JSON.stringify({ model: modelToTest }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setTestResult({
          ok: false,
          message: data.error || '연결에 실패했습니다. API 키와 모델명을 확인해 주세요.',
        });
        return;
      }

      setDraft((prev) => ({ ...prev, demoMode: false }));
      setTestResult({
        ok: true,
        message: `연결 성공! (${data.model})`,
        detail: `${data.keySource === 'client' ? '입력한 API 키' : '서버 .env.local 키'} · 응답 시간 ${data.latencyMs}ms · 데모 모드가 자동 해제되었습니다.`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message:
          err instanceof Error
            ? `네트워크 오류: ${err.message}`
            : '서버와 통신하지 못했습니다.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...draft,
      apiKey: draft.apiKey.trim(),
      model: draft.model.trim() || 'gemini-4-hydrogen',
    });
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-settings-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[16px] border border-[#e3e9f1] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#e3e9f1] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#eff6ff] text-[#1d4ed8]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 id="ai-settings-title" className="text-base font-extrabold text-[#172033]">
                AI 엔진 및 API 키 설정
              </h2>
              <p className="text-xs text-[#667085]">
                Gemini API 키 발급 안내 · 실시간 연결 테스트 · 최신 모델 선택
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#667085] transition hover:bg-slate-100 hover:text-[#172033]"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {/* API Key Issuance Guide Card */}
            <div className="rounded-[14px] border border-[#bfdbfe] bg-[#f0f7ff] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-sm font-extrabold text-[#1e3a8a]">
                  <HelpCircle className="h-4 w-4 text-[#1d4ed8]" />
                  Gemini API 키 발급 방법 (1분 완료)
                </div>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#1d4ed8] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1e40af]"
                >
                  Google AI Studio에서 발급받기
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
              <ol className="mt-3 space-y-1.5 pl-4 text-xs leading-relaxed text-[#334155] list-decimal">
                <li>
                  위 버튼을 눌러{' '}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-[#1d4ed8] underline underline-offset-2"
                  >
                    aistudio.google.com/apikey
                  </a>
                  에 접속한 뒤 Google 계정으로 로그인합니다.
                </li>
                <li>
                  화면 우측 상단의 <strong>「API 키 만들기 (Create API key)」</strong>를 눌러 새 키(
                  <code>AIza...</code>)를 생성하고 복사합니다.
                </li>
                <li>
                  아래 입력란에 붙여넣고 <strong>「연결 테스트」</strong> 버튼을 눌러 정상 연결을
                  확인한 뒤 저장하세요.
                </li>
              </ol>
            </div>

            {/* API Key Input + Connection Test Button */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="gemini-api-key"
                  className="flex items-center gap-1.5 text-sm font-bold text-[#172033]"
                >
                  <KeyRound className="h-4 w-4 text-[#1d4ed8]" />
                  Gemini API Key
                </label>
                <span className="text-[11px] text-[#667085]">
                  비워두면 서버 <code>.env.local</code> 키로 테스트
                </span>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <input
                    id="gemini-api-key"
                    type={showKey ? 'text' : 'password'}
                    value={draft.apiKey}
                    onChange={(e) => {
                      setTestResult(null);
                      setDraft((prev) => ({
                        ...prev,
                        apiKey: e.target.value,
                        demoMode: e.target.value.trim() ? false : prev.demoMode,
                      }));
                    }}
                    placeholder="AIzaSy... 형태의 API 키를 붙여넣으세요"
                    className="w-full rounded-[10px] border border-[#e3e9f1] bg-white py-2.5 pl-3.5 pr-10 text-sm text-[#172033] outline-none transition focus:border-[#1d4ed8] focus:ring-2 focus:ring-[#1d4ed8]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#667085] hover:text-[#172033]"
                    aria-label={showKey ? '키 숨기기' : '키 보기'}
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={testing}
                  onClick={() => void handleTestConnection()}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-[#0284c7] bg-[#f0f9ff] px-4 py-2.5 text-sm font-bold text-[#0284c7] transition hover:bg-[#0284c7] hover:text-white disabled:opacity-50"
                >
                  {testing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      테스트 중...
                    </>
                  ) : (
                    <>
                      <PlugZap className="h-4 w-4" />
                      연결 테스트
                    </>
                  )}
                </button>
              </div>

              {/* Connection Test Feedback Banner */}
              {testResult && (
                <div
                  className={`flex items-start gap-2.5 rounded-[10px] border px-3.5 py-2.5 text-xs ${
                    testResult.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-rose-200 bg-rose-50 text-rose-900'
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  )}
                  <div className="space-y-0.5">
                    <div className="font-bold">{testResult.message}</div>
                    {testResult.detail && (
                      <div className="text-[11px] opacity-90">{testResult.detail}</div>
                    )}
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 pt-0.5 text-xs text-[#667085]">
                <input
                  type="checkbox"
                  checked={draft.rememberKey}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, rememberKey: e.target.checked }))
                  }
                  className="rounded border-slate-300 accent-[#1d4ed8]"
                />
                이 브라우저(localStorage)에 API 키 저장 — 공용 PC에서는 체크 해제 권장
              </label>
            </div>

            {/* Latest AI Model Picker */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label htmlFor="gemini-model" className="text-sm font-bold text-[#172033]">
                  최신 AI 모델 선택
                </label>
                <span className="text-[11px] font-medium text-[#667085]">
                  직접 모델 ID 입력도 가능
                </span>
              </div>

              <input
                id="gemini-model"
                type="text"
                value={draft.model}
                onChange={(e) => {
                  setTestResult(null);
                  setDraft((prev) => ({ ...prev, model: e.target.value }));
                }}
                placeholder="예: gemini-4-hydrogen"
                className="w-full rounded-[10px] border border-[#e3e9f1] bg-white px-3.5 py-2 font-mono text-xs font-semibold text-[#172033] outline-none transition focus:border-[#1d4ed8] focus:ring-2 focus:ring-[#1d4ed8]/15"
              />

              <div className="space-y-3">
                {MODEL_GROUPS.map((groupName) => {
                  const groupModels = MODEL_PRESETS.filter((m) => m.group === groupName);
                  return (
                    <div key={groupName}>
                      <div className="mb-1.5 text-[11px] font-bold text-[#667085]">
                        {groupName}
                      </div>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {groupModels.map((preset) => {
                          const selected = draft.model === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                setTestResult(null);
                                setDraft((prev) => ({ ...prev, model: preset.id }));
                              }}
                              className={`flex flex-col rounded-[10px] border p-2.5 text-left transition ${
                                selected
                                  ? 'border-[#1d4ed8] bg-[#eff6ff] shadow-2xs'
                                  : 'border-[#e3e9f1] bg-white hover:border-[#93c5fd] hover:bg-[#fafbfc]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-xs font-extrabold ${
                                    selected ? 'text-[#1d4ed8]' : 'text-[#172033]'
                                  }`}
                                >
                                  {preset.label}
                                </span>
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                    selected
                                      ? 'bg-[#1d4ed8] text-white'
                                      : 'bg-[#f0f9ff] text-[#0284c7]'
                                  }`}
                                >
                                  {preset.tag}
                                </span>
                              </div>
                              <span className="mt-1 text-[11px] leading-snug text-[#667085]">
                                {preset.desc}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Demo Mode Toggle */}
            <div className="flex items-start justify-between gap-4 rounded-[12px] border border-[#e3e9f1] bg-[#fafbfc] p-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#172033]">데모 모드 사용</span>
                  <span className="rounded-full bg-[#eff6ff] px-2 py-0.5 text-[11px] font-semibold text-[#1d4ed8]">
                    API 키 불필요
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#667085]">
                  API 키 없이도 샘플 수능 시험지 OCR, 쌍둥이 변형, 해설 생성 및 PDF/DOCX/HWPX
                  출력을 즉시 체험할 수 있습니다.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.demoMode}
                onClick={() => setDraft((prev) => ({ ...prev, demoMode: !prev.demoMode }))}
                className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                  draft.demoMode ? 'bg-[#1d4ed8]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${
                    draft.demoMode ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-start gap-2 rounded-[10px] bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                입력한 API 키는 현재 앱의 <code>/api/*</code> 요청 헤더로만 전달되며 서버 파일이나
                로그에 저장되지 않습니다.
              </span>
            </div>
          </div>

          {/* Sticky Footer Actions */}
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#e3e9f1] bg-white px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[10px] border border-[#e3e9f1] bg-white px-4 py-2 text-sm font-semibold text-[#667085] transition hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-[10px] bg-[#1d4ed8] px-5 py-2 text-sm font-bold text-white transition hover:bg-[#1e40af]"
            >
              설정 저장
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
