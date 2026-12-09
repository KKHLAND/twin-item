'use client';

import { useMemo, useState } from 'react';
import {
  Columns2,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  Rows2,
} from 'lucide-react';
import { MathText } from '@/components/MathText';
import {
  exportExamToDocx,
  exportExamToHwpx,
  exportProjectToJson,
  resolveExamQuestions,
} from '@/lib/exporters';
import {
  CIRCLED_NUMBERS,
  type ExamMetadata,
  type ExamQuestion,
  type TwinPair,
} from '@/types/exam';

interface Step4ExamExportProps {
  metadata: ExamMetadata;
  setMetadata: React.Dispatch<React.SetStateAction<ExamMetadata>>;
  questions: ExamQuestion[];
  twins: Record<string, TwinPair>;
  notify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function Step4ExamExport({
  metadata,
  setMetadata,
  questions,
  twins,
  notify,
}: Step4ExamExportProps) {
  const [exporting, setExporting] = useState<'docx' | 'hwpx' | null>(null);

  const printableItems = useMemo(
    () => resolveExamQuestions(questions, twins, metadata.targetMode),
    [questions, twins, metadata.targetMode]
  );

  const totalScore = useMemo(
    () => printableItems.reduce((sum, item) => sum + item.score, 0),
    [printableItems]
  );

  const handleDocxExport = async () => {
    setExporting('docx');
    try {
      await exportExamToDocx(metadata, printableItems);
      notify('Word (.docx) 시험지 파일을 다운로드했습니다.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'DOCX 내보내기 실패', 'error');
    } finally {
      setExporting(null);
    }
  };

  const handleHwpxExport = async () => {
    setExporting('hwpx');
    try {
      const { equationCount } = await exportExamToHwpx(metadata, printableItems);
      notify(
        `한글 (.hwpx) 시험지 파일을 다운로드했습니다. (편집 가능 수식 개체 ${equationCount}개 포함)`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'HWPX 내보내기 실패', 'error');
    } finally {
      setExporting(null);
    }
  };

  const handleJsonExport = () => {
    exportProjectToJson({
      version: '1.0',
      exportedAt: new Date().toISOString(),
      metadata,
      questions,
      twins,
    });
    notify('JSON 프로젝트 백업을 저장했습니다.', 'success');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Control Drawer (Hidden on Print) */}
        <aside className="no-print space-y-4 lg:col-span-4">
          <div className="space-y-4.5 rounded-[16px] border border-[#e3e9f1] bg-white p-5">
            <h2 className="text-lg font-bold text-[#172033]">시험지 조판 및 내보내기</h2>

            {/* Source Mode */}
            <div>
              <label className="mb-1.5 block text-[13px] font-bold text-[#667085]">출력 대상 시험지</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMetadata((m) => ({ ...m, targetMode: 'twin' }))}
                  className={`rounded-[10px] border py-2.5 text-sm font-bold transition ${
                    metadata.targetMode === 'twin'
                      ? 'border-[#0284c7] bg-[#f0f9ff] text-[#0284c7]'
                      : 'border-[#e3e9f1] bg-white text-[#667085]'
                  }`}
                >
                  쌍둥이 시험지
                </button>
                <button
                  type="button"
                  onClick={() => setMetadata((m) => ({ ...m, targetMode: 'original' }))}
                  className={`rounded-[10px] border py-2.5 text-sm font-bold transition ${
                    metadata.targetMode === 'original'
                      ? 'border-[#1d4ed8] bg-[#eff6ff] text-[#1d4ed8]'
                      : 'border-[#e3e9f1] bg-white text-[#667085]'
                  }`}
                >
                  원본 시험지
                </button>
              </div>
            </div>

            {/* Layout Columns */}
            <div>
              <label className="mb-1.5 block text-[13px] font-bold text-[#667085]">단 구성</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMetadata((m) => ({ ...m, columns: 2 }))}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-[10px] border py-2.5 text-sm font-semibold transition ${
                    metadata.columns === 2
                      ? 'border-[#172033] bg-[#172033] text-white'
                      : 'border-[#e3e9f1] bg-white text-[#667085]'
                  }`}
                >
                  <Columns2 className="h-4 w-4" />
                  수능형 2단
                </button>
                <button
                  type="button"
                  onClick={() => setMetadata((m) => ({ ...m, columns: 1 }))}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-[10px] border py-2.5 text-sm font-semibold transition ${
                    metadata.columns === 1
                      ? 'border-[#172033] bg-[#172033] text-white'
                      : 'border-[#e3e9f1] bg-white text-[#667085]'
                  }`}
                >
                  <Rows2 className="h-4 w-4" />
                  내신·학습지 1단
                </button>
              </div>
            </div>

            {/* Exam Metadata */}
            <div className="space-y-3 border-t border-[#e3e9f1] pt-3.5">
              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#667085]">시험지 제목</label>
                <input
                  type="text"
                  value={metadata.title}
                  onChange={(e) => setMetadata((m) => ({ ...m, title: e.target.value }))}
                  className="w-full rounded-[10px] border border-[#e3e9f1] px-3 py-2 text-sm text-[#172033] outline-none focus:border-[#0284c7]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#667085]">영역 / 과목</label>
                  <input
                    type="text"
                    value={metadata.subject}
                    onChange={(e) => setMetadata((m) => ({ ...m, subject: e.target.value }))}
                    className="w-full rounded-[10px] border border-[#e3e9f1] px-3 py-2 text-sm text-[#172033] outline-none focus:border-[#0284c7]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#667085]">부제</label>
                  <input
                    type="text"
                    value={metadata.subtitle}
                    onChange={(e) => setMetadata((m) => ({ ...m, subtitle: e.target.value }))}
                    className="w-full rounded-[10px] border border-[#e3e9f1] px-3 py-2 text-sm text-[#172033] outline-none focus:border-[#0284c7]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#667085]">학년</label>
                  <input
                    type="text"
                    value={metadata.grade}
                    onChange={(e) => setMetadata((m) => ({ ...m, grade: e.target.value }))}
                    className="w-full rounded-[10px] border border-[#e3e9f1] px-2.5 py-2 text-sm text-[#172033]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#667085]">출제자</label>
                  <input
                    type="text"
                    value={metadata.teacher}
                    onChange={(e) => setMetadata((m) => ({ ...m, teacher: e.target.value }))}
                    className="w-full rounded-[10px] border border-[#e3e9f1] px-2.5 py-2 text-sm text-[#172033]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#667085]">시간(분)</label>
                  <input
                    type="number"
                    min={10}
                    max={240}
                    value={metadata.durationMinutes}
                    onChange={(e) =>
                      setMetadata((m) => ({
                        ...m,
                        durationMinutes: Number(e.target.value) || 50,
                      }))
                    }
                    className="w-full rounded-[10px] border border-[#e3e9f1] px-2.5 py-2 text-sm text-[#172033]"
                  />
                </div>
              </div>
            </div>

            {/* Section Toggles */}
            <div className="space-y-2 border-t border-[#e3e9f1] pt-3.5 text-sm">
              <label className="flex cursor-pointer items-center justify-between rounded-lg bg-[#fafbfc] px-3.5 py-2.5">
                <span className="font-semibold text-[#172033]">빠른 정답표 포함</span>
                <input
                  type="checkbox"
                  checked={metadata.showAnswerKey}
                  onChange={(e) =>
                    setMetadata((m) => ({ ...m, showAnswerKey: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#1d4ed8]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-lg bg-[#fafbfc] px-3.5 py-2.5">
                <span className="font-semibold text-[#172033]">정답 및 상세 해설 포함</span>
                <input
                  type="checkbox"
                  checked={metadata.showSolutions}
                  onChange={(e) =>
                    setMetadata((m) => ({ ...m, showSolutions: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#1d4ed8]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-lg bg-[#fafbfc] px-3.5 py-2.5">
                <span className="font-semibold text-[#172033]">해설에 힌트 함께 표시</span>
                <input
                  type="checkbox"
                  checked={metadata.showHints}
                  onChange={(e) => setMetadata((m) => ({ ...m, showHints: e.target.checked }))}
                  className="h-4 w-4 accent-[#0284c7]"
                />
              </label>
            </div>

            {/* Export Action Buttons */}
            <div className="space-y-2.5 border-t border-[#e3e9f1] pt-4">
              <button
                type="button"
                disabled={printableItems.length === 0}
                onClick={() => window.print()}
                className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#1d4ed8] py-3 text-[15px] font-semibold text-white transition hover:bg-[#1e40af] disabled:opacity-40"
              >
                <Printer className="h-4 w-4" />
                PDF 인쇄 / 저장 (A4)
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={printableItems.length === 0 || Boolean(exporting)}
                  onClick={() => void handleDocxExport()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-[#0284c7] bg-[#f0f9ff] py-2.5 text-sm font-bold text-[#0284c7] transition hover:bg-[#0284c7] hover:text-white disabled:opacity-40"
                >
                  {exporting === 'docx' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                  Word (.docx)
                </button>
                <button
                  type="button"
                  disabled={printableItems.length === 0 || Boolean(exporting)}
                  onClick={() => void handleHwpxExport()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-[#172033] bg-white py-2.5 text-sm font-bold text-[#172033] transition hover:bg-[#172033] hover:text-white disabled:opacity-40"
                >
                  {exporting === 'hwpx' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="h-4 w-4" />
                  )}
                  한글 (.hwpx)
                </button>
              </div>

              <button
                type="button"
                onClick={handleJsonExport}
                className="flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-[#e3e9f1] bg-[#fafbfc] py-2.5 text-[13px] font-semibold text-[#667085] transition hover:bg-slate-100 hover:text-[#172033]"
              >
                <FileJson className="h-4 w-4" />
                프로젝트 JSON 백업 다운로드
                <Download className="h-4 w-4" />
              </button>
            </div>
          </div>
        </aside>

        {/* Right Live A4 Exam Paper Preview */}
        <section className="lg:col-span-8">
          <div className="print-sheet mx-auto max-w-[920px] rounded-[16px] border border-[#e3e9f1] bg-white p-8 shadow-sm sm:p-10">
            {/* Authentic Korean CSAT Exam Header */}
            <header className="mb-7 border-b-2 border-[#172033] pb-5">
              <div className="flex items-center justify-between gap-4">
                <div className="rounded border-2 border-[#172033] px-3 py-1.5 text-xs font-extrabold tracking-wider text-[#172033]">
                  {metadata.grade || '고3'}
                </div>
                <div className="text-center">
                  <p className="text-xs font-semibold text-[#475467]">{metadata.title}</p>
                  <h1 className="mt-1 text-2xl font-black tracking-[0.22em] text-[#172033] sm:text-3xl">
                    {metadata.subject}
                  </h1>
                  <p className="mt-1 text-xs font-semibold text-[#1d4ed8]">{metadata.subtitle}</p>
                </div>
                <div className="rounded border border-[#172033] px-3 py-1.5 text-right text-[11px] font-semibold text-[#172033]">
                  <div>총 {printableItems.length}문항</div>
                  <div>{totalScore}점 만점</div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 pt-2.5 text-[11px] text-[#475467]">
                <span>
                  출제: {metadata.teacher} · 일시: {metadata.date} · 제한시간 {metadata.durationMinutes}분
                </span>
                <div className="flex items-center gap-4 font-semibold text-[#172033]">
                  <span>성명: _______________</span>
                  <span>번호: ________</span>
                </div>
              </div>
            </header>

            {/* Questions Body */}
            {printableItems.length === 0 ? (
              <p className="py-16 text-center text-base text-[#667085]">
                조판할 문항이 없습니다. 앞 단계에서 문항을 추가해 주세요.
              </p>
            ) : (
              <div className={metadata.columns === 2 ? 'exam-columns-2' : 'space-y-8'}>
                {printableItems.map((item) => (
                  <article
                    key={item.number}
                    className="exam-question-card mb-8 text-[15px] leading-7 text-[#172033]"
                  >
                    <div className="flex items-start gap-2">
                      <span className="shrink-0 text-[17px] font-extrabold text-[#172033]">
                        {item.number}.
                      </span>
                      <div className="min-w-0 flex-1">
                        <MathText text={item.stem} />
                        <span className="mt-0.5 inline-block text-[13px] font-bold text-[#475467]">
                          [{item.score}점]
                        </span>
                      </div>
                    </div>

                    {item.boxKind !== 'none' && item.boxContent.trim() && (
                      <div className="my-3 ml-5 rounded border border-slate-500 bg-white px-4 py-3">
                        <div className="mb-1.5 text-center text-[13px] font-bold tracking-[0.25em] text-[#172033]">
                          &lt; {item.boxKind} &gt;
                        </div>
                        <MathText text={item.boxContent} className="text-[14.5px]" />
                      </div>
                    )}

                    {item.type === 'multiple_choice' && item.choices.length > 0 ? (
                      <div className="mt-3 ml-5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[14.5px] sm:grid-cols-3">
                        {item.choices.map((choice, idx) => (
                          <div key={idx} className="flex items-baseline gap-1.5">
                            <span className="font-semibold">{CIRCLED_NUMBERS[idx]}</span>
                            <MathText text={choice} inline />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-3 ml-5 rounded border border-dashed border-slate-300 px-3.5 py-2.5 text-sm text-[#667085]">
                        {item.type === 'short_answer'
                          ? '[단답형] 답 : ______________________'
                          : '[서술형] 풀이 과정과 답을 서술하시오.'}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}

            {/* Answer Key & Solutions Page */}
            {(metadata.showAnswerKey || metadata.showSolutions) && printableItems.length > 0 && (
              <div className="print-page-break mt-10 border-t-2 border-[#172033] pt-7">
                {metadata.showAnswerKey && (
                  <div className="mb-8">
                    <h2 className="mb-3 text-lg font-extrabold text-[#172033]">빠른 정답표</h2>
                    <div className="overflow-hidden rounded-lg border border-slate-300">
                      <table className="w-full border-collapse text-center text-sm">
                        <thead className="bg-slate-100 text-[#172033]">
                          <tr>
                            <th className="border-b border-slate-300 px-3 py-2.5">문항</th>
                            <th className="border-b border-slate-300 px-3 py-2.5">정답</th>
                            <th className="border-b border-slate-300 px-3 py-2.5">배점</th>
                            <th className="border-b border-slate-300 px-3 py-2.5 text-left">
                              단원 / 난이도
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {printableItems.map((item) => (
                            <tr key={item.number} className="border-b border-slate-200 last:border-0">
                              <td className="px-3 py-2.5 font-bold">{item.number}번</td>
                              <td className="px-3 py-2.5 font-extrabold text-[#1d4ed8]">
                                <MathText text={item.answer || '-'} inline />
                              </td>
                              <td className="px-3 py-2.5">{item.score}점</td>
                              <td className="px-3 py-2.5 text-left text-[#475467]">
                                {item.topic} ({item.difficulty})
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {metadata.showSolutions && (
                  <div>
                    <h2 className="mb-4 text-lg font-extrabold text-[#172033]">
                      정답 및 상세 해설
                    </h2>
                    <div className="space-y-4">
                      {printableItems.map((item) => (
                        <div
                          key={item.number}
                          className="exam-question-card rounded-lg border border-[#e3e9f1] bg-[#fafbfc] p-4.5 text-[14.5px] leading-7"
                        >
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="font-extrabold text-[#0284c7]">
                              {item.number}번 · 정답:{' '}
                              <MathText text={item.answer || '-'} inline />
                            </span>
                            <span className="text-[13px] text-[#667085]">
                              {item.topic} · {item.difficulty} · {item.score}점
                            </span>
                          </div>
                          <MathText
                            text={item.explanation || '해설이 입력되지 않았습니다.'}
                            className="text-[#172033]"
                          />
                          {metadata.showHints && item.hint.trim() && (
                            <div className="mt-2.5 border-t border-[#e3e9f1] pt-2 text-[#475467]">
                              <strong>[힌트] </strong>
                              <MathText text={item.hint} inline />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
