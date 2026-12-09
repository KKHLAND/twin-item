'use client';

import { useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ImagePlus,
  Lightbulb,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { MathText } from '@/components/MathText';
import { extractScore } from '@/lib/math-render';
import {
  CIRCLED_NUMBERS,
  DIFFICULTY_LEVELS,
  type AISettings,
  type DifficultyLevel,
  type ExamQuestion,
  type QuestionBoxKind,
  type QuestionType,
} from '@/types/exam';

interface Step2QuestionEditorProps {
  questions: ExamQuestion[];
  setQuestions: React.Dispatch<React.SetStateAction<ExamQuestion[]>>;
  aiSettings: AISettings;
  onGoNext: () => void;
  notify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const LATEX_SNIPPETS = [
  { label: '분수', code: '\\frac{a}{b}' },
  { label: '제곱근', code: '\\sqrt{x}' },
  { label: '거듭제곱', code: 'x^{n}' },
  { label: '로그', code: '\\log_{2}{x}' },
  { label: '적분', code: '\\int_{a}^{b} f(x)\\,dx' },
  { label: '극한', code: '\\lim_{x \\to 0}' },
  { label: '시그마', code: '\\sum_{k=1}^{n} a_k' },
  { label: '부등호', code: '\\le' },
  { label: '블록 수식', code: '\n$$\n\n$$\n' },
];

export function Step2QuestionEditor({
  questions,
  setQuestions,
  aiSettings,
  onGoNext,
  notify,
}: Step2QuestionEditorProps) {
  const [selectedId, setSelectedId] = useState<string | null>(questions[0]?.id ?? null);
  const [aiInstruction, setAiInstruction] = useState('');
  const [aiBusy, setAiBusy] = useState<'explanation' | 'hint' | 'refine' | null>(null);
  const stemRef = useRef<HTMLTextAreaElement | null>(null);

  const activeQuestion =
    questions.find((q) => q.id === selectedId) ?? questions[0] ?? null;

  const updateQuestion = (patch: Partial<ExamQuestion>) => {
    if (!activeQuestion) return;
    setQuestions((prev) =>
      prev.map((q) => (q.id === activeQuestion.id ? { ...q, ...patch } : q))
    );
  };

  const handleAddBlankQuestion = () => {
    const nextNum = questions.reduce((max, q) => Math.max(max, q.number), 0) + 1;
    const created: ExamQuestion = {
      id: `q-manual-${Date.now()}`,
      number: nextNum,
      stem: '함수 $f(x) = x^2 - 2x + 3$의 최솟값을 구하시오.',
      boxKind: 'none',
      boxContent: '',
      type: 'multiple_choice',
      choices: ['1', '2', '3', '4', '5'],
      score: 3,
      difficulty: '기본',
      topic: '이차함수의 최대와 최소',
      answer: '②',
      explanation: '$f(x) = (x - 1)^2 + 2$이므로 $x = 1$일 때 최솟값 $2$를 갖습니다.',
      hint: '완전제곱식으로 변형해 꼭짓점의 $y$좌표를 확인하세요.',
      ocrStatus: 'done',
    };
    setQuestions((prev) => [...prev, created]);
    setSelectedId(created.id);
    notify(`${nextNum}번 새 문항을 추가했습니다.`, 'success');
  };

  const handleDeleteQuestion = (id: string) => {
    setQuestions((prev) => {
      const remaining = prev.filter((q) => q.id !== id);
      if (selectedId === id) {
        setSelectedId(remaining[0]?.id ?? null);
      }
      return remaining.map((q, idx) => ({ ...q, number: idx + 1 }));
    });
  };

  const insertLatexAtCursor = (snippet: string) => {
    if (!activeQuestion) return;
    const el = stemRef.current;
    const wrapped = snippet.includes('$$') ? snippet : `$${snippet}$`;
    if (!el) {
      updateQuestion({ stem: activeQuestion.stem + wrapped });
      return;
    }
    const start = el.selectionStart ?? activeQuestion.stem.length;
    const end = el.selectionEnd ?? start;
    const nextStem =
      activeQuestion.stem.slice(0, start) + wrapped + activeQuestion.stem.slice(end);
    updateQuestion({ stem: nextStem });
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + wrapped.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleAiAssist = async (action: 'explanation' | 'hint' | 'refine') => {
    if (!activeQuestion) return;
    setAiBusy(action);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (aiSettings.apiKey.trim()) headers['x-gemini-api-key'] = aiSettings.apiKey.trim();

      const res = await fetch('/api/ai-assist', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          question: activeQuestion,
          action,
          instruction: aiInstruction,
          demoMode: aiSettings.demoMode,
          model: aiSettings.model,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI 요청에 실패했습니다.');

      const patch: Partial<ExamQuestion> = {};
      if (typeof data.explanation === 'string' && data.explanation.trim()) {
        patch.explanation = data.explanation.trim();
      }
      if (typeof data.hint === 'string' && data.hint.trim()) {
        patch.hint = data.hint.trim();
      }
      if (typeof data.stem === 'string' && data.stem.trim()) {
        patch.stem = data.stem.trim();
      }
      if (typeof data.boxContent === 'string' && action === 'refine') {
        patch.boxContent = data.boxContent.trim();
      }
      if (typeof data.answer === 'string' && data.answer.trim()) {
        patch.answer = data.answer.trim();
      }

      updateQuestion(patch);
      notify(data.note || 'AI 보조 결과를 적용했습니다.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI 보조 오류', 'error');
    } finally {
      setAiBusy(null);
    }
  };

  const handleChoiceChange = (idx: number, val: string) => {
    if (!activeQuestion) return;
    const next = [...activeQuestion.choices];
    next[idx] = val;
    updateQuestion({ choices: next });
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Sidebar: Question List */}
        <aside className="space-y-3 lg:col-span-3">
          <div className="rounded-[16px] border border-[#e3e9f1] bg-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#172033]">
                문항 목록 ({questions.length})
              </h3>
              <button
                type="button"
                onClick={handleAddBlankQuestion}
                className="inline-flex items-center gap-1 rounded-[8px] bg-[#eff6ff] px-3 py-1.5 text-[13px] font-semibold text-[#1d4ed8] transition hover:bg-[#1d4ed8] hover:text-white"
              >
                <Plus className="h-4 w-4" />
                문항 추가
              </button>
            </div>

            <div className="mt-3 max-h-[600px] space-y-2.5 overflow-y-auto pr-1">
              {questions.length === 0 ? (
                <p className="rounded-[10px] bg-[#fafbfc] p-4 text-center text-sm text-[#667085]">
                  아직 등록된 문항이 없습니다. 1단계에서 OCR하거나 [문항 추가]를 눌러
                  직접 입력하세요.
                </p>
              ) : (
                questions.map((q) => {
                  const isActive = activeQuestion?.id === q.id;
                  return (
                    <div
                      key={q.id}
                      onClick={() => setSelectedId(q.id)}
                      className={`group cursor-pointer rounded-[12px] border p-3.5 transition ${
                        isActive
                          ? 'border-[#1d4ed8] bg-[#eff6ff]/65 shadow-xs'
                          : 'border-[#e3e9f1] bg-[#fafbfc] hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-md text-[13px] font-bold ${
                              isActive
                                ? 'bg-[#1d4ed8] text-white'
                                : 'bg-[#172033] text-white'
                            }`}
                          >
                            {q.number}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 text-xs font-semibold text-[#475467] ring-1 ring-[#e3e9f1]">
                            {q.score}점
                          </span>
                          <span className="rounded bg-[#f0f9ff] px-2 py-0.5 text-xs font-semibold text-[#0284c7]">
                            {q.difficulty}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteQuestion(q.id);
                          }}
                          className="rounded p-1 text-[#667085] opacity-0 transition hover:bg-blue-50 hover:text-[#1d4ed8] group-hover:opacity-100"
                          aria-label="문항 삭제"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-2 truncate text-[13px] text-[#667085]">
                        {q.topic || '단원 미지정'} · 정답: {q.answer || '-'}
                      </p>
                    </div>
                  );
                })
              )}
            </div>

            {questions.length > 0 && (
              <button
                type="button"
                onClick={onGoNext}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#0284c7] py-2.5 text-sm font-semibold text-white transition hover:bg-[#0369a1]"
              >
                3단계: 쌍둥이 시험지 생성
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </aside>

        {/* Main Editor + Live KaTeX Preview */}
        <section className="space-y-4 lg:col-span-9">
          {!activeQuestion ? (
            <div className="rounded-[16px] border border-[#e3e9f1] bg-white p-12 text-center">
              <p className="text-sm text-[#667085]">편집할 문항을 선택하거나 추가해 주세요.</p>
              <button
                type="button"
                onClick={handleAddBlankQuestion}
                className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1e40af]"
              >
                <Plus className="h-4 w-4" />첫 문항 만들기
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              {/* Left Split: Source Crop + Live KaTeX Preview */}
              <div className="space-y-4 xl:col-span-5">
                {activeQuestion.sourceImageUrl && (
                  <div className="rounded-[16px] border border-[#e3e9f1] bg-white p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-[#667085]">
                        원본 크롭 이미지 ({activeQuestion.number}번)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateQuestion({
                            figureDataUrl: activeQuestion.figureDataUrl
                              ? undefined
                              : activeQuestion.sourceImageUrl,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#e3e9f1] px-2 py-1 text-[11px] font-medium text-[#172033] hover:bg-slate-50"
                      >
                        <ImagePlus className="h-3 w-3" />
                        {activeQuestion.figureDataUrl ? '도형 첨부 해제' : '도형으로 첨부'}
                      </button>
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeQuestion.sourceImageUrl}
                      alt={`${activeQuestion.number}번 원본`}
                      className="max-h-64 w-full rounded-lg border border-[#e3e9f1] bg-[#fafbfc] object-contain p-2"
                    />
                  </div>
                )}

                {/* Real-time KaTeX Render Card */}
                <div className="rounded-[16px] border border-[#e3e9f1] bg-white p-5">
                  <div className="mb-3.5 flex items-center justify-between border-b border-[#e3e9f1] pb-2.5">
                    <span className="text-sm font-bold text-[#1d4ed8]">
                      실시간 KaTeX 수식 미리보기
                    </span>
                    <span className="text-[13px] text-[#667085]">
                      [{activeQuestion.score}점] · {activeQuestion.topic}
                    </span>
                  </div>

                  <div className="space-y-3.5 text-base leading-7 text-[#172033]">
                    <div className="flex items-start gap-2">
                      <span className="font-bold">{activeQuestion.number}.</span>
                      <div className="flex-1">
                        <MathText text={activeQuestion.stem} />
                      </div>
                    </div>

                    {activeQuestion.figureDataUrl && (
                      <div className="rounded-lg border border-[#e3e9f1] bg-[#fafbfc] p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={activeQuestion.figureDataUrl}
                          alt="첨부 도형"
                          className="mx-auto max-h-40 object-contain"
                        />
                      </div>
                    )}

                    {activeQuestion.boxKind !== 'none' && activeQuestion.boxContent.trim() && (
                      <div className="rounded-lg border border-slate-400 bg-[#fafbfc] p-4">
                        <div className="mb-2 text-center text-sm font-bold tracking-widest text-[#172033]">
                          &lt; {activeQuestion.boxKind} &gt;
                        </div>
                        <MathText text={activeQuestion.boxContent} className="text-[15px]" />
                      </div>
                    )}

                    {activeQuestion.type === 'multiple_choice' &&
                      activeQuestion.choices.length > 0 && (
                        <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-1 sm:grid-cols-3">
                          {activeQuestion.choices.map((choice, idx) => (
                            <div key={idx} className="flex items-baseline gap-1.5 text-[15px]">
                              <span className="font-semibold text-[#172033]">
                                {CIRCLED_NUMBERS[idx]}
                              </span>
                              <MathText text={choice} inline />
                            </div>
                          ))}
                        </div>
                      )}
                  </div>

                  {/* Answer / Solution preview */}
                  <div className="mt-4 space-y-2.5 rounded-[12px] bg-[#f0f9ff]/75 p-4 text-[14.5px] leading-relaxed">
                    <div className="flex items-center gap-2 font-bold text-[#0284c7]">
                      <span>[정답]</span>
                      <MathText text={activeQuestion.answer || '미입력'} inline />
                    </div>
                    {activeQuestion.explanation && (
                      <div className="border-t border-[#0284c7]/15 pt-2.5 text-[#172033]">
                        <div className="mb-1 font-semibold text-[#475467]">[해설]</div>
                        <MathText text={activeQuestion.explanation} />
                      </div>
                    )}
                    {activeQuestion.hint && (
                      <div className="border-t border-[#0284c7]/15 pt-2.5 text-[#475467]">
                        <span className="font-semibold">[힌트] </span>
                        <MathText text={activeQuestion.hint} inline />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Split: Structured Form */}
              <div className="space-y-4.5 rounded-[16px] border border-[#e3e9f1] bg-white p-5 xl:col-span-7">
                {/* Metadata Row */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-[#667085]">유형</label>
                    <select
                      value={activeQuestion.type}
                      onChange={(e) => {
                        const nextType = e.target.value as QuestionType;
                        updateQuestion({
                          type: nextType,
                          choices:
                            nextType === 'multiple_choice' && activeQuestion.choices.length === 0
                              ? ['', '', '', '', '']
                              : activeQuestion.choices,
                        });
                      }}
                      className="w-full rounded-[10px] border border-[#e3e9f1] bg-white px-3 py-2 text-sm font-medium text-[#172033] outline-none focus:border-[#0284c7]"
                    >
                      <option value="multiple_choice">객관식 5지선다</option>
                      <option value="short_answer">단답형</option>
                      <option value="essay">서술형</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-[#667085]">배점</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      step={0.5}
                      value={activeQuestion.score}
                      onChange={(e) =>
                        updateQuestion({ score: Number.parseFloat(e.target.value) || 3 })
                      }
                      className="w-full rounded-[10px] border border-[#e3e9f1] px-3 py-2 text-sm text-[#172033] outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-[#667085]">난이도</label>
                    <select
                      value={activeQuestion.difficulty}
                      onChange={(e) =>
                        updateQuestion({ difficulty: e.target.value as DifficultyLevel })
                      }
                      className="w-full rounded-[10px] border border-[#e3e9f1] bg-white px-3 py-2 text-sm font-medium text-[#172033] outline-none focus:border-[#0284c7]"
                    >
                      {DIFFICULTY_LEVELS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-[#667085]">단원</label>
                    <input
                      type="text"
                      value={activeQuestion.topic}
                      onChange={(e) => updateQuestion({ topic: e.target.value })}
                      className="w-full rounded-[10px] border border-[#e3e9f1] px-3 py-2 text-sm text-[#172033] outline-none focus:border-[#0284c7]"
                    />
                  </div>
                </div>

                {/* Quick LaTeX Math Toolbar */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-sm font-bold text-[#172033]">
                      [문제] 발문 (LaTeX: $인라인$, $$블록$$)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const detected = extractScore(activeQuestion.stem);
                        if (detected) {
                          updateQuestion({ score: detected });
                          notify(`발문에서 배점 [${detected}점]을 추출했습니다.`, 'info');
                        } else {
                          notify('발문에 [3점] 형태의 배점 표기가 없습니다.', 'info');
                        }
                      }}
                      className="text-[13px] font-medium text-[#0284c7] hover:underline"
                    >
                      발문에서 배점 자동 추출
                    </button>
                  </div>
                  <div className="mb-2.5 flex flex-wrap gap-1.5">
                    {LATEX_SNIPPETS.map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => insertLatexAtCursor(s.code)}
                        className="rounded-md border border-[#e3e9f1] bg-[#fafbfc] px-2.5 py-1 text-[13px] font-medium text-[#475467] transition hover:border-[#0284c7] hover:bg-[#f0f9ff] hover:text-[#0284c7]"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    ref={stemRef}
                    rows={4}
                    value={activeQuestion.stem}
                    onChange={(e) => updateQuestion({ stem: e.target.value })}
                    className="w-full rounded-[10px] border border-[#e3e9f1] p-3.5 font-mono text-[14.5px] leading-7 text-[#172033] outline-none focus:border-[#0284c7] focus:ring-2 focus:ring-[#0284c7]/15"
                  />
                </div>

                {/* <보기> Box Editor */}
                <div className="space-y-2.5 rounded-[12px] border border-[#e3e9f1] bg-[#fafbfc] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#172033]">박스 영역 (&lt;보기&gt; / &lt;증명&gt;)</span>
                    <div className="flex gap-1.5">
                      {(['none', '보기', '증명', '조건'] as QuestionBoxKind[]).map((kind) => (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => updateQuestion({ boxKind: kind })}
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                            activeQuestion.boxKind === kind
                              ? 'bg-[#172033] text-white'
                              : 'bg-white text-[#667085] ring-1 ring-[#e3e9f1]'
                          }`}
                        >
                          {kind === 'none' ? '없음' : `<${kind}>`}
                        </button>
                      ))}
                    </div>
                  </div>
                  {activeQuestion.boxKind !== 'none' && (
                    <textarea
                      rows={3}
                      value={activeQuestion.boxContent}
                      onChange={(e) => updateQuestion({ boxContent: e.target.value })}
                      placeholder="ㄱ. ...&#10;ㄴ. ...&#10;ㄷ. ..."
                      className="w-full rounded-[10px] border border-[#e3e9f1] bg-white p-3 font-mono text-[14px] leading-6 text-[#172033] outline-none focus:border-[#0284c7]"
                    />
                  )}
                </div>

                {/* Multiple Choice Editor */}
                {activeQuestion.type === 'multiple_choice' && (
                  <div>
                    <label className="mb-2 block text-sm font-bold text-[#172033]">
                      선택지 (① ~ ⑤)
                    </label>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
                      {[0, 1, 2, 3, 4].map((idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-[#475467]">
                            {CIRCLED_NUMBERS[idx]}
                          </span>
                          <input
                            type="text"
                            value={activeQuestion.choices[idx] ?? ''}
                            onChange={(e) => handleChoiceChange(idx, e.target.value)}
                            className="w-full rounded-[8px] border border-[#e3e9f1] px-2.5 py-2 text-sm text-[#172033] outline-none focus:border-[#0284c7]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Answer / Explanation / Hint */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-sm font-bold text-[#172033]">[정답]</label>
                    <input
                      type="text"
                      value={activeQuestion.answer}
                      onChange={(e) => updateQuestion({ answer: e.target.value })}
                      placeholder="예: ③ 또는 27"
                      className="w-full rounded-[10px] border border-[#e3e9f1] px-3.5 py-2.5 text-[15px] font-semibold text-[#1d4ed8] outline-none focus:border-[#1d4ed8]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-bold text-[#172033]">[힌트]</label>
                    <input
                      type="text"
                      value={activeQuestion.hint}
                      onChange={(e) => updateQuestion({ hint: e.target.value })}
                      placeholder="풀이 방향을 열어주는 한 줄 힌트"
                      className="w-full rounded-[10px] border border-[#e3e9f1] px-3.5 py-2.5 text-sm text-[#172033] outline-none focus:border-[#0284c7]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-bold text-[#172033]">[해설]</label>
                  <textarea
                    rows={4}
                    value={activeQuestion.explanation}
                    onChange={(e) => updateQuestion({ explanation: e.target.value })}
                    className="w-full rounded-[10px] border border-[#e3e9f1] p-3.5 font-mono text-[14.5px] leading-7 text-[#172033] outline-none focus:border-[#0284c7]"
                  />
                </div>

                {/* Per-item AI Command Bar */}
                <div className="rounded-[12px] border border-[#0284c7]/25 bg-[#f0f9ff]/70 p-4">
                  <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-[#0284c7]">
                    <Sparkles className="h-4 w-4" />
                    문항별 AI 교사 조교
                  </div>
                  <input
                    type="text"
                    value={aiInstruction}
                    onChange={(e) => setAiInstruction(e.target.value)}
                    placeholder="선택 지시사항 (예: 중학생도 이해할 수 있게 단계를 더 친절하게 풀어줘)"
                    className="mb-3 w-full rounded-[8px] border border-[#e3e9f1] bg-white px-3.5 py-2 text-sm text-[#172033] outline-none focus:border-[#0284c7]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={Boolean(aiBusy)}
                      onClick={() => void handleAiAssist('explanation')}
                      className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#0284c7] px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-[#0369a1] disabled:opacity-50"
                    >
                      {aiBusy === 'explanation' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <BookOpen className="h-4 w-4" />
                      )}
                      AI 해설 요청
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(aiBusy)}
                      onClick={() => void handleAiAssist('hint')}
                      className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#0284c7] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#0284c7] transition hover:bg-[#f0f9ff] disabled:opacity-50"
                    >
                      {aiBusy === 'hint' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Lightbulb className="h-4 w-4" />
                      )}
                      AI 힌트 요청
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(aiBusy)}
                      onClick={() => void handleAiAssist('refine')}
                      className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e3e9f1] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#172033] transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      {aiBusy === 'refine' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Wand2 className="h-4 w-4" />
                      )}
                      AI 문항 다듬기
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
