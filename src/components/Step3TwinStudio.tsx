'use client';

import { useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { MathText } from '@/components/MathText';
import {
  CIRCLED_NUMBERS,
  DIFFICULTY_LEVELS,
  TWIN_INTENSITY_META,
  type AISettings,
  type DifficultyLevel,
  type ExamQuestion,
  type TwinCandidate,
  type TwinIntensity,
  type TwinPair,
} from '@/types/exam';

interface Step3TwinStudioProps {
  questions: ExamQuestion[];
  twins: Record<string, TwinPair>;
  setTwins: React.Dispatch<React.SetStateAction<Record<string, TwinPair>>>;
  aiSettings: AISettings;
  onGoNext: () => void;
  notify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function Step3TwinStudio({
  questions,
  twins,
  setTwins,
  aiSettings,
  onGoNext,
  notify,
}: Step3TwinStudioProps) {
  const [intensity, setIntensity] = useState<TwinIntensity>('numeric');
  const [targetDifficulty, setTargetDifficulty] = useState<DifficultyLevel | 'auto'>('auto');
  const [candidateCount, setCandidateCount] = useState<number>(2);
  const [customPrompt, setCustomPrompt] = useState('');
  const [busyQuestionIds, setBusyQuestionIds] = useState<Record<string, boolean>>({});
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [expandedSolutions, setExpandedSolutions] = useState<Record<string, boolean>>({});

  const adoptedCount = questions.filter((q) => {
    const pair = twins[q.id];
    return pair && pair.candidates.length > 0;
  }).length;

  const generateForQuestion = async (question: ExamQuestion) => {
    setBusyQuestionIds((prev) => ({ ...prev, [question.id]: true }));
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (aiSettings.apiKey.trim()) headers['x-gemini-api-key'] = aiSettings.apiKey.trim();

      const res = await fetch('/api/twin', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          question,
          intensity,
          targetDifficulty,
          count: candidateCount,
          customPrompt,
          demoMode: aiSettings.demoMode,
          model: aiSettings.model,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '쌍둥이 문항 생성 실패');

      const candidates: TwinCandidate[] = data.candidates ?? [];
      setTwins((prev) => ({
        ...prev,
        [question.id]: {
          sourceQuestionId: question.id,
          candidates,
          selectedCandidateId: candidates[0]?.id ?? null,
        },
      }));
      return true;
    } catch (err) {
      notify(
        `${question.number}번 쌍둥이 생성 오류: ${err instanceof Error ? err.message : '실패'}`,
        'error'
      );
      return false;
    } finally {
      setBusyQuestionIds((prev) => ({ ...prev, [question.id]: false }));
    }
  };

  const handleBatchGenerate = async () => {
    if (questions.length === 0) return;
    setBatchProgress({ done: 0, total: questions.length });
    let success = 0;
    for (let i = 0; i < questions.length; i++) {
      const ok = await generateForQuestion(questions[i]);
      if (ok) success += 1;
      setBatchProgress({ done: i + 1, total: questions.length });
    }
    setBatchProgress(null);
    notify(`${success}/${questions.length}문항 쌍둥이 생성을 완료했습니다.`, 'success');
  };

  const selectCandidate = (questionId: string, candidateId: string) => {
    setTwins((prev) => {
      const pair = prev[questionId];
      if (!pair) return prev;
      return {
        ...prev,
        [questionId]: { ...pair, selectedCandidateId: candidateId },
      };
    });
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
      {/* Control Banner */}
      <div className="rounded-[16px] border border-[#e3e9f1] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#f0f9ff] text-[#0284c7]">
                <Layers className="h-5 w-5" />
              </span>
              <h2 className="text-xl font-bold text-[#172033]">쌍둥이 시험지 생성 스튜디오</h2>
              <span className="rounded-full bg-[#f0f9ff] px-3 py-1 text-[13px] font-bold text-[#0284c7]">
                생성 완료 {adoptedCount} / {questions.length}
              </span>
            </div>
            <p className="mt-1.5 text-sm text-[#667085]">
              원본 문항의 단원·구조·풀이 흐름을 유지한 채 변형 강도와 난이도에 맞춰 새로운 쌍둥이
              문항과 검증된 해설을 생성합니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={questions.length === 0 || Boolean(batchProgress)}
              onClick={() => void handleBatchGenerate()}
              className="inline-flex items-center gap-2 rounded-[10px] bg-[#0284c7] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0369a1] disabled:opacity-50"
            >
              {batchProgress ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  일괄 생성 중 ({batchProgress.done}/{batchProgress.total})
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  전체 시험지 쌍둥이 일괄 생성
                </>
              )}
            </button>

            <button
              type="button"
              disabled={questions.length === 0}
              onClick={onGoNext}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1d4ed8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1e40af] disabled:opacity-40"
            >
              4단계: 시험지 조판·내보내기
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Settings Controls */}
        <div className="mt-4 grid grid-cols-1 gap-3.5 border-t border-[#e3e9f1] pt-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <label className="mb-1.5 block text-[13px] font-bold text-[#667085]">변형 강도</label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {(Object.keys(TWIN_INTENSITY_META) as TwinIntensity[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setIntensity(key)}
                  title={TWIN_INTENSITY_META[key].description}
                  className={`rounded-[10px] border px-2.5 py-2.5 text-[13.5px] font-semibold transition ${
                    intensity === key
                      ? 'border-[#0284c7] bg-[#f0f9ff] text-[#0284c7]'
                      : 'border-[#e3e9f1] bg-[#fafbfc] text-[#475467] hover:bg-slate-100'
                  }`}
                >
                  {TWIN_INTENSITY_META[key].label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[13px] font-bold text-[#667085]">목표 난이도</label>
            <select
              value={targetDifficulty}
              onChange={(e) =>
                setTargetDifficulty(e.target.value as DifficultyLevel | 'auto')
              }
              className="w-full rounded-[10px] border border-[#e3e9f1] bg-white px-3 py-2.5 text-sm font-medium text-[#172033] outline-none focus:border-[#0284c7]"
            >
              <option value="auto">원본 난이도 유지</option>
              {DIFFICULTY_LEVELS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[13px] font-bold text-[#667085]">문항당 후보 수</label>
            <select
              value={candidateCount}
              onChange={(e) => setCandidateCount(Number(e.target.value))}
              className="w-full rounded-[10px] border border-[#e3e9f1] bg-white px-3 py-2.5 text-sm font-medium text-[#172033] outline-none focus:border-[#0284c7]"
            >
              <option value={1}>1개 후보</option>
              <option value={2}>2개 후보 비교</option>
              <option value={3}>3개 후보 비교</option>
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[13px] font-bold text-[#667085]">
              교사 맞춤 지시 (선택)
            </label>
            <input
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="예: 정답이 자연수로 떨어지게 출제"
              className="w-full rounded-[10px] border border-[#e3e9f1] bg-white px-3.5 py-2.5 text-sm text-[#172033] outline-none focus:border-[#0284c7]"
            />
          </div>
        </div>
      </div>

      {/* Empty Notice */}
      {questions.length === 0 ? (
        <div className="rounded-[16px] border border-[#e3e9f1] bg-white p-12 text-center text-sm text-[#667085]">
          1단계 또는 2단계에서 문항을 먼저 등록해 주세요.
        </div>
      ) : (
        <div className="space-y-4">
          {questions.map((question) => {
            const pair = twins[question.id];
            const activeCandidate =
              pair?.candidates.find((c) => c.id === pair.selectedCandidateId) ??
              pair?.candidates[0] ??
              null;
            const isBusy = Boolean(busyQuestionIds[question.id]);
            const showSol = Boolean(expandedSolutions[question.id]);

            return (
              <div
                key={question.id}
                className="overflow-hidden rounded-[16px] border border-[#e3e9f1] bg-white shadow-2xs"
              >
                <div className="grid grid-cols-1 divide-y divide-[#e3e9f1] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                  {/* Left: Original Question */}
                  <div className="p-6">
                    <div className="mb-3.5 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#eff6ff] px-3 py-1 text-[13px] font-bold text-[#1d4ed8]">
                          원본 {question.number}번
                        </span>
                        <span className="text-[13px] font-medium text-[#667085]">
                          {question.topic} · {question.difficulty} · {question.score}점
                        </span>
                      </div>
                      <span className="text-sm font-bold text-[#172033]">
                        정답: {question.answer || '-'}
                      </span>
                    </div>

                    <div className="space-y-3 text-base leading-7 text-[#172033]">
                      <MathText text={question.stem} />

                      {question.boxKind !== 'none' && question.boxContent.trim() && (
                        <div className="rounded-lg border border-slate-300 bg-[#fafbfc] p-3.5 text-[14.5px]">
                          <div className="mb-1.5 text-center font-bold">
                            &lt; {question.boxKind} &gt;
                          </div>
                          <MathText text={question.boxContent} />
                        </div>
                      )}

                      {question.type === 'multiple_choice' && question.choices.length > 0 && (
                        <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-1 text-[15px]">
                          {question.choices.map((c, idx) => (
                            <span key={idx} className="inline-flex items-baseline gap-1.5">
                              <strong>{CIRCLED_NUMBERS[idx]}</strong>
                              <MathText text={c} inline />
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Twin Question Candidate */}
                  <div className="bg-[#f0f9ff]/35 p-6">
                    <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#0284c7] px-3 py-1 text-[13px] font-bold text-white">
                          쌍둥이 {question.number}번
                        </span>
                        {pair && pair.candidates.length > 1 && (
                          <div className="flex items-center gap-1.5">
                            {pair.candidates.map((cand, idx) => {
                              const selected = cand.id === activeCandidate?.id;
                              return (
                                <button
                                  key={cand.id}
                                  type="button"
                                  onClick={() => selectCandidate(question.id, cand.id)}
                                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                                    selected
                                      ? 'bg-[#172033] text-white'
                                      : 'bg-white text-[#667085] ring-1 ring-[#e3e9f1] hover:bg-slate-50'
                                  }`}
                                >
                                  {selected && <Check className="h-3.5 w-3.5" />}
                                  후보 {idx + 1}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void generateForQuestion(question)}
                        className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#0284c7] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#0284c7] transition hover:bg-[#0284c7] hover:text-white disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <RefreshCw className="h-4 w-4" />
                        )}
                        {activeCandidate ? '다시 생성' : '쌍둥이 생성'}
                      </button>
                    </div>

                    {!activeCandidate ? (
                      <div className="flex min-h-[140px] flex-col items-center justify-center rounded-[12px] border border-dashed border-[#0284c7]/35 bg-white/75 p-5 text-center">
                        <p className="text-sm text-[#667085]">
                          아직 생성된 쌍둥이 문항이 없습니다.
                        </p>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void generateForQuestion(question)}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-[8px] bg-[#0284c7] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0369a1]"
                        >
                          <Sparkles className="h-4 w-4" />이 문항 쌍둥이 만들기
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3 text-base leading-7 text-[#172033]">
                        <MathText text={activeCandidate.stem} />

                        {activeCandidate.boxKind !== 'none' &&
                          activeCandidate.boxContent.trim() && (
                            <div className="rounded-lg border border-slate-300 bg-white p-3.5 text-[14.5px]">
                              <div className="mb-1.5 text-center font-bold">
                                &lt; {activeCandidate.boxKind} &gt;
                              </div>
                              <MathText text={activeCandidate.boxContent} />
                            </div>
                          )}

                        {activeCandidate.type === 'multiple_choice' &&
                          activeCandidate.choices.length > 0 && (
                            <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-1 text-[15px]">
                              {activeCandidate.choices.map((c, idx) => (
                                <span key={idx} className="inline-flex items-baseline gap-1.5">
                                  <strong>{CIRCLED_NUMBERS[idx]}</strong>
                                  <MathText text={c} inline />
                                </span>
                              ))}
                            </div>
                          )}

                        {activeCandidate.rationale && (
                          <div className="rounded-[10px] bg-white/90 px-3.5 py-2.5 text-sm text-[#475467] ring-1 ring-[#0284c7]/15">
                            <span className="font-bold text-[#0284c7]">변형 의도: </span>
                            {activeCandidate.rationale}
                          </div>
                        )}

                        <div className="flex items-center justify-between border-t border-[#0284c7]/15 pt-3 text-sm">
                          <span className="font-bold text-[#0284c7]">
                            정답: {activeCandidate.answer || '-'} ({activeCandidate.difficulty})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSolutions((prev) => ({
                                ...prev,
                                [question.id]: !prev[question.id],
                              }))
                            }
                            className="inline-flex items-center gap-1 font-semibold text-[#475467] hover:text-[#172033]"
                          >
                            {showSol ? (
                              <>
                                해설 접기 <ChevronUp className="h-4 w-4" />
                              </>
                            ) : (
                              <>
                                해설·힌트 보기 <ChevronDown className="h-4 w-4" />
                              </>
                            )}
                          </button>
                        </div>

                        {showSol && (
                          <div className="space-y-2 rounded-[10px] bg-white p-4 text-[14.5px] leading-7 text-[#172033] ring-1 ring-[#e3e9f1]">
                            <div className="font-bold text-[#0284c7]">[단계별 해설]</div>
                            <MathText text={activeCandidate.explanation} />
                            {activeCandidate.hint && (
                              <div className="border-t border-[#e3e9f1] pt-2 text-[#667085]">
                                <strong>[힌트] </strong>
                                <MathText text={activeCandidate.hint} inline />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
