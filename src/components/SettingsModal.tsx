'use client';

import { useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldAlert, Sparkles, X } from 'lucide-react';
import type { AISettings } from '@/types/exam';

interface SettingsModalProps {
  open: boolean;
  settings: AISettings;
  onClose: () => void;
  onSave: (next: AISettings) => void;
}

const PRESET_MODELS = [
  { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen (기본)' },
  { id: 'gemini-3.8-flash', label: 'gemini-3.8-flash' },
  { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash' },
  { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro' },
];

export function SettingsModal({ open, settings, onClose, onSave }: SettingsModalProps) {
  const [draft, setDraft] = useState<AISettings>(settings);
  const [showKey, setShowKey] = useState(false);

  if (!open) return null;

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
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-settings-title"
    >
      <div className="w-full max-w-lg rounded-[16px] border border-[#e3e9f1] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#e3e9f1] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#f1f5fd] text-[#2f68c5]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 id="ai-settings-title" className="text-base font-bold text-[#172033]">
                AI 엔진 및 API 설정
              </h2>
              <p className="text-xs text-[#667085]">
                Gemini Vision OCR · 쌍둥이 출제 · 해설 생성 설정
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

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {/* Demo Mode Toggle */}
          <div className="flex items-start justify-between gap-4 rounded-[12px] border border-[#e3e9f1] bg-[#fafbfc] p-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#172033]">데모 모드 사용</span>
                <span className="rounded-full bg-[#fbf2f3] px-2 py-0.5 text-[11px] font-semibold text-[#be1e2e]">
                  API 키 불필요
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#667085]">
                API 키가 없어도 샘플 수능 수학 시험지 OCR, 쌍둥이 변형, 해설 생성 및
                PDF/DOCX/HWPX 내보내기를 즉시 테스트할 수 있습니다.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.demoMode}
              onClick={() => setDraft((prev) => ({ ...prev, demoMode: !prev.demoMode }))}
              className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                draft.demoMode ? 'bg-[#be1e2e]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${
                  draft.demoMode ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* API Key Input */}
          <div className="space-y-1.5">
            <label
              htmlFor="gemini-api-key"
              className="flex items-center gap-1.5 text-sm font-semibold text-[#172033]"
            >
              <KeyRound className="h-4 w-4 text-[#667085]" />
              Gemini API Key
            </label>
            <div className="relative">
              <input
                id="gemini-api-key"
                type={showKey ? 'text' : 'password'}
                value={draft.apiKey}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    apiKey: e.target.value,
                    demoMode: e.target.value.trim() ? false : prev.demoMode,
                  }))
                }
                placeholder="AIza... (비워두면 서버 .env.local 또는 데모 모드 사용)"
                className="w-full rounded-[10px] border border-[#e3e9f1] bg-white py-2.5 pl-3.5 pr-10 text-sm text-[#172033] outline-none transition focus:border-[#2f68c5] focus:ring-2 focus:ring-[#2f68c5]/15"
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
            <label className="mt-1.5 flex items-center gap-2 text-xs text-[#667085]">
              <input
                type="checkbox"
                checked={draft.rememberKey}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, rememberKey: e.target.checked }))
                }
                className="rounded border-slate-300 text-[#2f68c5]"
              />
              이 브라우저(localStorage)에 키 저장 — 공용 PC에서는 체크 해제 권장
            </label>
          </div>

          {/* Model Selector */}
          <div className="space-y-1.5">
            <label htmlFor="gemini-model" className="block text-sm font-semibold text-[#172033]">
              Gemini 모델
            </label>
            <input
              id="gemini-model"
              type="text"
              value={draft.model}
              onChange={(e) => setDraft((prev) => ({ ...prev, model: e.target.value }))}
              className="w-full rounded-[10px] border border-[#e3e9f1] bg-white px-3.5 py-2 text-sm text-[#172033] outline-none transition focus:border-[#2f68c5] focus:ring-2 focus:ring-[#2f68c5]/15"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {PRESET_MODELS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, model: preset.id }))}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                    draft.model === preset.id
                      ? 'border-[#2f68c5] bg-[#f1f5fd] text-[#2f68c5]'
                      : 'border-[#e3e9f1] bg-white text-[#667085] hover:bg-slate-50'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-[10px] bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              API 키는 오직 현재 앱의 <code>/api/*</code> 요청 헤더로만 전달되며 서버에 저장되거나
              로그에 기록되지 않습니다. 배포 환경에서는 서버 <code>.env.local</code>의{' '}
              <code>GEMINI_API_KEY</code> 설정을 권장합니다.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#e3e9f1] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[10px] border border-[#e3e9f1] bg-white px-4 py-2 text-sm font-medium text-[#667085] transition hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-[10px] bg-[#be1e2e] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#921825]"
            >
              설정 저장
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
