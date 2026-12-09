'use client';

import { useCallback, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  FileText,
  Lightbulb,
  Loader2,
  RotateCcw,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { MathText } from '@/components/MathText';
import {
  cropRegionFromDataUrl,
  generateSampleExamPage,
  renderImageFileToPage,
  renderPdfFileToPages,
} from '@/lib/canvas-utils';
import {
  CIRCLED_NUMBERS,
  type AISettings,
  type ExamPage,
  type ExamQuestion,
  type NormalizedBBox,
  type PageRegion,
} from '@/types/exam';

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface DragState {
  mode: 'move' | 'resize' | 'draw';
  regionId?: string;
  handle?: ResizeHandle;
  startX: number;
  startY: number;
  originBox?: NormalizedBBox;
}

interface Step1UploadOcrProps {
  pages: ExamPage[];
  setPages: React.Dispatch<React.SetStateAction<ExamPage[]>>;
  questions: ExamQuestion[];
  setQuestions: React.Dispatch<React.SetStateAction<ExamQuestion[]>>;
  aiSettings: AISettings;
  onUpsertQuestionFromRegion: (
    region: PageRegion,
    data: Omit<ExamQuestion, 'id' | 'pageIndex' | 'regionId' | 'sourceImageUrl'>
  ) => void;
  onGoNext: () => void;
  notify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const HANDLES: Array<{ id: ResizeHandle; className: string; cursor: string }> = [
  { id: 'nw', className: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
  { id: 'n', className: '-top-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
  { id: 'ne', className: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
  { id: 'e', className: 'top-1/2 -right-1.5 -translate-y-1/2', cursor: 'ew-resize' },
  { id: 'se', className: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
  { id: 's', className: '-bottom-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
  { id: 'sw', className: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
  { id: 'w', className: 'top-1/2 -left-1.5 -translate-y-1/2', cursor: 'ew-resize' },
];

const QUICK_MATH_TOOLS = [
  { label: '분수', snippet: '$\\frac{a}{b}$' },
  { label: '제곱근', snippet: '$\\sqrt{x}$' },
  { label: '지수', snippet: '$x^n$' },
  { label: '적분', snippet: '$\\int_a^b f(x)\\,dx$' },
  { label: '극한', snippet: '$\\lim_{x\\to 0}$' },
  { label: '수식블록', snippet: '\n$$\n\n$$\n' },
];

function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v));
}

export function Step1UploadOcr({
  pages,
  setPages,
  questions,
  setQuestions,
  aiSettings,
  onUpsertQuestionFromRegion,
  onGoNext,
  notify,
}: Step1UploadOcrProps) {
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(
    pages[0]?.regions[0]?.id ?? null
  );
  const [drawMode, setDrawMode] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<{ done: number; total: number } | null>(null);
  const [draftDrawBox, setDraftDrawBox] = useState<NormalizedBBox | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [editorTab, setEditorTab] = useState<'question' | 'solution' | 'preview'>('question');
  const [aiBusy, setAiBusy] = useState<'explanation' | 'hint' | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stemInputRef = useRef<HTMLTextAreaElement | null>(null);

  const activePage = pages[activePageIndex] ?? pages[0] ?? null;
  const effectiveSelectedId =
    selectedRegionId && activePage?.regions.some((r) => r.id === selectedRegionId)
      ? selectedRegionId
      : activePage?.regions[0]?.id ?? null;

  const selectedRegion =
    activePage?.regions.find((r) => r.id === effectiveSelectedId) ?? null;

  const linkedQuestion =
    (selectedRegion && questions.find((q) => q.regionId === selectedRegion.id)) ||
    questions[questions.length - 1] ||
    null;

  const buildHeaders = useCallback((): HeadersInit => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (aiSettings.apiKey.trim()) {
      headers['x-gemini-api-key'] = aiSettings.apiKey.trim();
    }
    return headers;
  }, [aiSettings.apiKey]);

  const updateLinkedQuestion = (patch: Partial<ExamQuestion>) => {
    if (!linkedQuestion) return;
    setQuestions((prev) =>
      prev.map((q) => (q.id === linkedQuestion.id ? { ...q, ...patch } : q))
    );
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setIsUploading(true);
    try {
      const createdPages: ExamPage[] = [];
      let nextIndex = pages.length;

      for (const file of Array.from(fileList)) {
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          const pdfPages = await renderPdfFileToPages(file, nextIndex);
          createdPages.push(...pdfPages);
          nextIndex += pdfPages.length;
        } else if (file.type.startsWith('image/')) {
          const imgPage = await renderImageFileToPage(file, nextIndex);
          createdPages.push(imgPage);
          nextIndex += 1;
        }
      }

      if (createdPages.length === 0) {
        notify('PDF 또는 이미지(PNG, JPG, WebP) 파일만 지원합니다.', 'error');
        return;
      }

      setPages((prev) => [...prev, ...createdPages]);
      setActivePageIndex(pages.length);
      setSelectedRegionId(null);
      notify(`${createdPages.length}개 페이지를 불러왔습니다.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '파일 로딩 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleLoadSample = async () => {
    setIsUploading(true);
    try {
      const samplePage = await generateSampleExamPage();
      setPages([samplePage]);
      setActivePageIndex(0);
      setSelectedRegionId(samplePage.regions[0]?.id ?? null);
      notify('2026 수능 수학 샘플 시험지(4문항)를 불러왔습니다.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '샘플 생성 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const updateActivePageRegions = useCallback(
    (updater: (regions: PageRegion[]) => PageRegion[]) => {
      if (!activePage) return;
      setPages((prev) =>
        prev.map((page) =>
          page.id === activePage.id ? { ...page, regions: updater(page.regions) } : page
        )
      );
    },
    [activePage, setPages]
  );

  const handleDetectRegions = async () => {
    if (!activePage) return;
    setIsDetecting(true);
    try {
      const res = await fetch('/api/detect-regions', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          imageDataUrl: activePage.dataUrl,
          demoMode: aiSettings.demoMode,
          model: aiSettings.model,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '영역 자동 감지에 실패했습니다.');

      const detected: Array<{ number: number; bbox: NormalizedBBox }> = data.regions ?? [];
      if (detected.length === 0) {
        notify('감지된 문항 영역이 없습니다. [+ 영역 추가]로 직접 그려보세요.', 'info');
        return;
      }

      const nextRegions: PageRegion[] = await Promise.all(
        detected.map(async (item, idx) => ({
          id: `region-${activePage.index}-${Date.now()}-${idx}`,
          pageIndex: activePage.index,
          number: item.number || idx + 1,
          bbox: item.bbox,
          croppedDataUrl: await cropRegionFromDataUrl(activePage.dataUrl, item.bbox),
          status: 'idle' as const,
        }))
      );

      updateActivePageRegions(() => nextRegions);
      setSelectedRegionId(nextRegions[0]?.id ?? null);
      notify(
        `${nextRegions.length}개 문항 영역을 감지했습니다.${data.demoMode ? ' (데모 모드)' : ''}`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : '영역 감지 오류', 'error');
    } finally {
      setIsDetecting(false);
    }
  };

  const runOcrForRegions = async (targets: PageRegion[]) => {
    if (!activePage || targets.length === 0) return;
    setOcrProgress({ done: 0, total: targets.length });

    let completed = 0;
    for (const region of targets) {
      updateActivePageRegions((list) =>
        list.map((r) => (r.id === region.id ? { ...r, status: 'processing' } : r))
      );

      try {
        const cropped =
          region.croppedDataUrl || (await cropRegionFromDataUrl(activePage.dataUrl, region.bbox));
        const res = await fetch('/api/ocr', {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({
            imageDataUrl: cropped,
            questionNumber: region.number,
            demoMode: aiSettings.demoMode,
            model: aiSettings.model,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'OCR 요청 실패');

        const updatedRegion: PageRegion = {
          ...region,
          croppedDataUrl: cropped,
          status: 'done',
        };
        updateActivePageRegions((list) =>
          list.map((r) => (r.id === region.id ? updatedRegion : r))
        );
        onUpsertQuestionFromRegion(updatedRegion, data.question);
        setSelectedRegionId(region.id);
      } catch (err) {
        updateActivePageRegions((list) =>
          list.map((r) => (r.id === region.id ? { ...r, status: 'error' } : r))
        );
        notify(
          `${region.number}번 문항 OCR 오류: ${err instanceof Error ? err.message : '실패'}`,
          'error'
        );
      } finally {
        completed += 1;
        setOcrProgress({ done: completed, total: targets.length });
      }
    }

    setOcrProgress(null);
    notify(`${targets.length}개 문항 OCR을 완료했습니다.`, 'success');
  };

  const handleQuickAi = async (action: 'explanation' | 'hint') => {
    if (!linkedQuestion) return;
    setAiBusy(action);
    try {
      const res = await fetch('/api/ai-assist', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          question: linkedQuestion,
          action,
          demoMode: aiSettings.demoMode,
          model: aiSettings.model,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI 요청 실패');
      updateLinkedQuestion({
        ...(data.explanation ? { explanation: data.explanation } : {}),
        ...(data.hint ? { hint: data.hint } : {}),
        ...(data.answer ? { answer: data.answer } : {}),
      });
      setEditorTab('solution');
      notify(data.note || 'AI 결과를 반영했습니다.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI 요청 오류', 'error');
    } finally {
      setAiBusy(null);
    }
  };

  const insertSnippet = (snippet: string) => {
    if (!linkedQuestion) return;
    const el = stemInputRef.current;
    if (!el) {
      updateLinkedQuestion({ stem: linkedQuestion.stem + snippet });
      return;
    }
    const start = el.selectionStart ?? linkedQuestion.stem.length;
    const end = el.selectionEnd ?? start;
    const next = linkedQuestion.stem.slice(0, start) + snippet + linkedQuestion.stem.slice(end);
    updateLinkedQuestion({ stem: next });
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const getRelativePoint = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: clamp((clientX - rect.left) / rect.width),
      y: clamp((clientY - rect.top) / rect.height),
    };
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePage || !drawMode) return;
    e.preventDefault();
    const pt = getRelativePoint(e.clientX, e.clientY);
    dragRef.current = { mode: 'draw', startX: pt.x, startY: pt.y };
    setDraftDrawBox([pt.x, pt.y, pt.x, pt.y]);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleRegionPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    region: PageRegion,
    handle?: ResizeHandle
  ) => {
    if (drawMode) return;
    e.stopPropagation();
    e.preventDefault();
    setSelectedRegionId(region.id);
    const pt = getRelativePoint(e.clientX, e.clientY);
    dragRef.current = {
      mode: handle ? 'resize' : 'move',
      regionId: region.id,
      handle,
      startX: pt.x,
      startY: pt.y,
      originBox: [...region.bbox] as NormalizedBBox,
    };
    stageRef.current?.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !activePage) return;
    const pt = getRelativePoint(e.clientX, e.clientY);

    if (drag.mode === 'draw') {
      setDraftDrawBox([
        Math.min(drag.startX, pt.x),
        Math.min(drag.startY, pt.y),
        Math.max(drag.startX, pt.x),
        Math.max(drag.startY, pt.y),
      ]);
      return;
    }

    if (!drag.originBox || !drag.regionId) return;
    const [ox1, oy1, ox2, oy2] = drag.originBox;
    const dx = pt.x - drag.startX;
    const dy = pt.y - drag.startY;
    const minSize = 0.04;

    let next: NormalizedBBox = [ox1, oy1, ox2, oy2];

    if (drag.mode === 'move') {
      const w = ox2 - ox1;
      const h = oy2 - oy1;
      const nx1 = clamp(ox1 + dx, 0, 1 - w);
      const ny1 = clamp(oy1 + dy, 0, 1 - h);
      next = [nx1, ny1, nx1 + w, ny1 + h];
    } else if (drag.mode === 'resize' && drag.handle) {
      let [x1, y1, x2, y2] = [ox1, oy1, ox2, oy2];
      if (drag.handle.includes('w')) x1 = clamp(ox1 + dx, 0, ox2 - minSize);
      if (drag.handle.includes('e')) x2 = clamp(ox2 + dx, ox1 + minSize, 1);
      if (drag.handle.includes('n')) y1 = clamp(oy1 + dy, 0, oy2 - minSize);
      if (drag.handle.includes('s')) y2 = clamp(oy2 + dy, oy1 + minSize, 1);
      next = [x1, y1, x2, y2];
    }

    updateActivePageRegions((list) =>
      list.map((r) => (r.id === drag.regionId ? { ...r, bbox: next } : r))
    );
  };

  const handleStagePointerUp = async () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || !activePage) return;

    if (drag.mode === 'draw' && draftDrawBox) {
      const [x1, y1, x2, y2] = draftDrawBox;
      setDraftDrawBox(null);
      if (x2 - x1 >= 0.04 && y2 - y1 >= 0.04) {
        const nextNumber =
          activePage.regions.reduce((max, r) => Math.max(max, r.number), 0) + 1;
        const cropped = await cropRegionFromDataUrl(activePage.dataUrl, draftDrawBox);
        const newRegion: PageRegion = {
          id: `region-${activePage.index}-${Date.now()}`,
          pageIndex: activePage.index,
          number: nextNumber,
          bbox: draftDrawBox,
          croppedDataUrl: cropped,
          status: 'idle',
        };
        updateActivePageRegions((list) => [...list, newRegion]);
        setSelectedRegionId(newRegion.id);
        setDrawMode(false);
      }
      return;
    }

    if (drag.regionId) {
      const target = activePage.regions.find((r) => r.id === drag.regionId);
      if (target) {
        const cropped = await cropRegionFromDataUrl(activePage.dataUrl, target.bbox);
        updateActivePageRegions((list) =>
          list.map((r) => (r.id === target.id ? { ...r, croppedDataUrl: cropped } : r))
        );
      }
    }
  };

  const handleDeleteRegion = (id: string) => {
    updateActivePageRegions((list) => list.filter((r) => r.id !== id));
    if (selectedRegionId === id) setSelectedRegionId(null);
  };

  return (
    <section id="ocr-workbench" className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6">
      {/* PixyNote Centered Section Heading */}
      <div className="mb-8 text-center">
        <p className="text-sm font-bold text-[#1d4ed8]">시험지 OCR 체험</p>
        <h3 className="mt-2 text-[26px] font-extrabold tracking-[-0.03em] text-[#172033] sm:text-[32px]">
          PDF 속 수식도 바로 편집할 수 있어요
        </h3>
        <p className="mt-2.5 text-base text-[#667085]">
          문항 영역 위의 <strong className="text-[#172033]">인식하기</strong>를 누르거나 내 시험지를
          올려 보세요. 문제와 수식이 오른쪽 편집기에 즉시 나타나요.
        </p>
      </div>

      {/* Empty Upload Dropzone */}
      {!activePage ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            void handleFiles(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center rounded-[16px] border-2 border-dashed bg-white px-6 py-16 text-center transition pixy-shadow-sm ${
            isDragOver ? 'border-[#1d4ed8] bg-[#eff6ff]/70' : 'border-[#e3e9f1]'
          }`}
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#eff6ff] text-[#1d4ed8]">
            {isUploading ? (
              <Loader2 className="h-8 w-8 animate-spin" />
            ) : (
              <Upload className="h-8 w-8" />
            )}
          </div>
          <h4 className="mt-5 text-lg font-bold text-[#172033]">
            시험지 PDF 또는 이미지를 끌어다 놓으세요
          </h4>
          <p className="mt-2 max-w-md text-sm text-[#667085]">
            고해상도 캔버스로 변환한 뒤 AI 문항 감지 및 KaTeX 수식 OCR을 바로 실행합니다.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-[#1d4ed8] px-5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1e40af]"
            >
              <Upload className="h-4 w-4" />내 파일 업로드
            </button>
            <button
              type="button"
              disabled={isUploading}
              onClick={handleLoadSample}
              className="inline-flex h-11 items-center gap-2 rounded-[10px] border border-[#0284c7] bg-[#f0f9ff] px-5 text-sm font-bold text-[#0284c7] transition hover:bg-[#0284c7] hover:text-white"
            >
              <Sparkles className="h-4 w-4" />
              2026 수능 샘플 PDF 불러오기
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      ) : (
        /* Signature PixyNote 50/50 Split-Pane OCR Workbench Card */
        <div className="overflow-hidden rounded-[16px] border border-[#e3e9f1] bg-white pixy-shadow-lg">
          <div className="grid grid-cols-1 divide-y divide-[#e3e9f1] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {/* LEFT PANE: PDF / Image Viewer with 8-handle Boxes & Floating Dark Action Bar */}
            <div className="flex flex-col">
              {/* Left Pane Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e3e9f1] px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eff6ff] text-[#1d4ed8]">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[#172033]">
                      {activePage.name}
                    </div>
                    <div className="text-xs text-[#667085]">
                      감지된 문항 {activePage.regions.length}개 · OCR 완료 {questions.length}개
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDrawMode((m) => !m)}
                    className={`inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1.5 text-[13px] font-semibold transition ${
                      drawMode
                        ? 'border-[#1d4ed8] bg-[#1d4ed8] text-white'
                        : 'border-[#bae6fd] bg-[#f0f9ff] text-[#0369a1] hover:bg-[#e0f2fe]'
                    }`}
                  >
                    <Crosshair className="h-4 w-4" />
                    {drawMode ? '드래그로 그리기' : '+ 영역 추가'}
                  </button>
                  <button
                    type="button"
                    disabled={isDetecting}
                    onClick={handleDetectRegions}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e3e9f1] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#1d4ed8] transition hover:bg-[#eff6ff] disabled:opacity-50"
                  >
                    {isDetecting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Wand2 className="h-4 w-4" />
                    )}
                    AI 감지
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e3e9f1] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#172033] transition hover:bg-slate-50"
                  >
                    <Upload className="h-4 w-4" />내 파일 업로드
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,image/png,image/jpeg,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handleFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              {/* Left Pane Canvas Stage */}
              <div className="flex-1 bg-[#f1f5f9] p-4 sm:p-5">
                <div
                  ref={stageRef}
                  onPointerDown={handleStagePointerDown}
                  onPointerMove={handleStagePointerMove}
                  onPointerUp={handleStagePointerUp}
                  className={`relative mx-auto w-full max-w-[560px] select-none rounded-md bg-white shadow-md ${
                    drawMode ? 'cursor-crosshair' : 'cursor-default'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activePage.dataUrl}
                    alt={activePage.name}
                    draggable={false}
                    className="block h-auto w-full rounded-md select-none"
                  />

                  {activePage.regions.map((region) => {
                    const [x1, y1, x2, y2] = region.bbox;
                    const isSelected = region.id === effectiveSelectedId;
                    const isDone = region.status === 'done';
                    return (
                      <div
                        key={region.id}
                        onPointerDown={(e) => handleRegionPointerDown(e, region)}
                        style={{
                          left: `${x1 * 100}%`,
                          top: `${y1 * 100}%`,
                          width: `${(x2 - x1) * 100}%`,
                          height: `${(y2 - y1) * 100}%`,
                        }}
                        className={`absolute rounded-md border-2 transition-colors ${
                          isSelected
                            ? 'z-20 cursor-move border-[#1d4ed8] bg-[#1d4ed8]/10'
                            : isDone
                              ? 'z-10 cursor-pointer border-emerald-500/80 bg-emerald-500/8 hover:bg-emerald-500/14'
                              : 'z-10 cursor-pointer border-[#38bdf8] bg-[#0ea5e9]/8 hover:bg-[#0ea5e9]/15'
                        }`}
                      >
                        {/* Corner Number Badge */}
                        <div
                          className={`absolute -top-6 left-0 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-extrabold text-white shadow-xs ${
                            isSelected
                              ? 'bg-[#1d4ed8]'
                              : isDone
                                ? 'bg-emerald-600'
                                : 'bg-[#0284c7]'
                          }`}
                        >
                          <span>{region.number}</span>
                          {region.status === 'processing' && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          {region.status === 'done' && <CheckCircle2 className="h-3 w-3" />}
                        </div>

                        {/* PixyNote Signature Floating Dark Action Pill on Active Box */}
                        {isSelected && !drawMode && (
                          <div
                            onPointerDown={(e) => e.stopPropagation()}
                            className="absolute -top-12 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-[10px] bg-[#172033] p-1.5 text-white shadow-lg"
                          >
                            <button
                              type="button"
                              disabled={Boolean(ocrProgress)}
                              onClick={() => void runOcrForRegions([region])}
                              className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#1d4ed8] px-3 py-1 text-xs font-bold text-white transition hover:bg-[#2563eb] disabled:opacity-50"
                            >
                              <ScanLine className="h-3.5 w-3.5" />
                              {region.number}번 문항 인식하기
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRegion(region.id)}
                              className="inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              삭제
                            </button>
                          </div>
                        )}

                        {/* 8-directional Resize Handles */}
                        {isSelected &&
                          !drawMode &&
                          HANDLES.map((h) => (
                            <div
                              key={h.id}
                              onPointerDown={(e) => handleRegionPointerDown(e, region, h.id)}
                              style={{ cursor: h.cursor }}
                              className={`absolute h-3 w-3 rounded-full border-2 border-[#1d4ed8] bg-white shadow ${h.className}`}
                            />
                          ))}
                      </div>
                    );
                  })}

                  {draftDrawBox && (
                    <div
                      style={{
                        left: `${draftDrawBox[0] * 100}%`,
                        top: `${draftDrawBox[1] * 100}%`,
                        width: `${(draftDrawBox[2] - draftDrawBox[0]) * 100}%`,
                        height: `${(draftDrawBox[3] - draftDrawBox[1]) * 100}%`,
                      }}
                      className="pointer-events-none absolute z-30 rounded-md border-2 border-dashed border-[#1d4ed8] bg-[#1d4ed8]/12"
                    />
                  )}
                </div>
              </div>

              {/* Left Pane Footer Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e3e9f1] bg-white px-4 py-3 text-sm">
                <span className="text-xs text-[#667085]">
                  PDF 다중 페이지 · PNG / JPG / WebP 지원
                </span>
                <div className="flex items-center gap-2">
                  {pages.length > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={activePageIndex <= 0}
                        onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
                        className="rounded-md border border-[#e3e9f1] p-1 text-[#667085] hover:bg-slate-50 disabled:opacity-35"
                        aria-label="이전 페이지"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="px-1.5 text-sm font-semibold text-[#172033]">
                        {activePageIndex + 1} / {pages.length}
                      </span>
                      <button
                        type="button"
                        disabled={activePageIndex >= pages.length - 1}
                        onClick={() =>
                          setActivePageIndex((i) => Math.min(pages.length - 1, i + 1))
                        }
                        className="rounded-md border border-[#e3e9f1] p-1 text-[#667085] hover:bg-slate-50 disabled:opacity-35"
                        aria-label="다음 페이지"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={activePage.regions.length === 0 || Boolean(ocrProgress)}
                    onClick={() => void runOcrForRegions(activePage.regions)}
                    className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#1d4ed8] px-3.5 py-2 text-[13px] font-bold text-white transition hover:bg-[#1e40af] disabled:opacity-40"
                  >
                    {ocrProgress ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        인식 중 ({ocrProgress.done}/{ocrProgress.total})
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        전체 일괄 인식 ({activePage.regions.length})
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT PANE: PixyNote-style Instant Recognition Result Editor */}
            <div className="flex flex-col bg-white">
              {/* Right Pane Header */}
              <div className="flex items-center justify-between border-b border-[#e3e9f1] px-4 py-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f0f9ff] text-[#0284c7]">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <span className="text-[15px] font-extrabold text-[#172033]">인식 결과 편집</span>
                  {linkedQuestion && (
                    <span className="rounded-full bg-[#eff6ff] px-2.5 py-0.5 text-xs font-bold text-[#1d4ed8]">
                      {linkedQuestion.number}번 · {linkedQuestion.score}점
                    </span>
                  )}
                </div>

                {questions.length > 0 && (
                  <button
                    type="button"
                    onClick={onGoNext}
                    className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#172033] px-3.5 py-2 text-[13px] font-bold text-white transition hover:bg-[#1e3354]"
                  >
                    상세 편집·쌍둥이 ({questions.length})
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Toolbar Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e3e9f1] bg-[#fafbfc] px-4 py-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-1">
                  {QUICK_MATH_TOOLS.map((tool) => (
                    <button
                      key={tool.label}
                      type="button"
                      disabled={!linkedQuestion}
                      onClick={() => insertSnippet(tool.snippet)}
                      className="rounded-md px-2.5 py-1 text-[13px] font-semibold text-[#475467] transition hover:bg-[#eff6ff] hover:text-[#1d4ed8] disabled:opacity-40"
                    >
                      {tool.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!linkedQuestion || Boolean(aiBusy)}
                    onClick={() => void handleQuickAi('explanation')}
                    className="inline-flex items-center gap-1 rounded-md bg-[#eff6ff] px-2.5 py-1 text-[13px] font-bold text-[#1d4ed8] transition hover:bg-[#dbeafe] disabled:opacity-40"
                  >
                    {aiBusy === 'explanation' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <BookOpen className="h-3.5 w-3.5" />
                    )}
                    AI 해설
                  </button>
                  <button
                    type="button"
                    disabled={!linkedQuestion || Boolean(aiBusy)}
                    onClick={() => void handleQuickAi('hint')}
                    className="inline-flex items-center gap-1 rounded-md bg-[#f0f9ff] px-2.5 py-1 text-[13px] font-bold text-[#0284c7] transition hover:bg-[#e0f2fe] disabled:opacity-40"
                  >
                    {aiBusy === 'hint' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Lightbulb className="h-3.5 w-3.5" />
                    )}
                    AI 힌트
                  </button>
                  <button
                    type="button"
                    disabled={!linkedQuestion}
                    onClick={() =>
                      linkedQuestion && updateLinkedQuestion({ stem: '', boxContent: '' })
                    }
                    className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[13px] font-semibold text-[#667085] hover:bg-slate-100 hover:text-[#172033] disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    초기화
                  </button>
                </div>
              </div>

              {/* Sub-tabs (문제 / 해설·정답 / 미리보기) */}
              <div className="flex items-center gap-6 border-b border-[#e3e9f1] px-5 pt-3 text-sm font-bold">
                {(
                  [
                    { id: 'question', label: '문제' },
                    { id: 'solution', label: '정답 · 해설' },
                    { id: 'preview', label: 'KaTeX 미리보기' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setEditorTab(tab.id)}
                    className={`border-b-2 pb-2.5 transition ${
                      editorTab === tab.id
                        ? 'border-[#1d4ed8] text-[#1d4ed8]'
                        : 'border-transparent text-[#667085] hover:text-[#172033]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Right Pane Workspace Body */}
              <div className="flex-1 p-5">
                {!linkedQuestion ? (
                  <div className="flex h-full min-h-[380px] flex-col items-start justify-between">
                    <p className="text-base text-[#98a2b3]">
                      인식한 문항이 여기에 표시돼요.
                    </p>
                    <div className="w-full rounded-[12px] border border-dashed border-[#bfdbfe] bg-[#f8fbff] p-5 text-center">
                      <p className="text-sm text-[#475467]">
                        왼쪽 시험지 상자 위의{' '}
                        <strong className="text-[#1d4ed8]">
                          [{selectedRegion?.number ?? 1}번 문항 인식하기]
                        </strong>{' '}
                        또는 아래 버튼을 눌러 수식 OCR을 바로 체험해 보세요.
                      </p>
                      <button
                        type="button"
                        disabled={!selectedRegion || Boolean(ocrProgress)}
                        onClick={() =>
                          selectedRegion && void runOcrForRegions([selectedRegion])
                        }
                        className="mt-3.5 inline-flex items-center gap-1.5 rounded-[10px] bg-[#1d4ed8] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#1e40af] disabled:opacity-40"
                      >
                        <ScanLine className="h-4 w-4" />
                        {selectedRegion?.number ?? 1}번 문항 지금 인식하기
                      </button>
                    </div>
                  </div>
                ) : editorTab === 'question' ? (
                  <div className="space-y-4">
                    <div>
                      <textarea
                        ref={stemInputRef}
                        rows={5}
                        value={linkedQuestion.stem}
                        onChange={(e) => updateLinkedQuestion({ stem: e.target.value })}
                        placeholder="발문과 LaTeX 수식($...$, $$...$$)을 입력하세요."
                        className="w-full rounded-[10px] border border-[#e3e9f1] p-3.5 font-mono text-[14.5px] leading-7 text-[#172033] outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-[#1d4ed8]/15"
                      />
                    </div>

                    {linkedQuestion.boxKind !== 'none' && (
                      <div className="rounded-[10px] border border-[#bfdbfe] bg-[#f8fbff] p-3.5">
                        <div className="mb-1.5 text-xs font-bold text-[#1d4ed8]">
                          &lt; {linkedQuestion.boxKind} &gt;
                        </div>
                        <textarea
                          rows={3}
                          value={linkedQuestion.boxContent}
                          onChange={(e) =>
                            updateLinkedQuestion({ boxContent: e.target.value })
                          }
                          className="w-full rounded-lg border border-[#e3e9f1] bg-white p-3 font-mono text-[14px] leading-6 text-[#172033] outline-none focus:border-[#1d4ed8]"
                        />
                      </div>
                    )}

                    {/* Instant Live Preview Strip */}
                    <div className="rounded-[12px] border border-[#e3e9f1] bg-[#fafbfc] p-4.5 text-[15.5px] leading-7 text-[#172033]">
                      <div className="mb-2.5 flex items-center justify-between text-xs font-bold text-[#1d4ed8]">
                        <span>실시간 수식 렌더</span>
                        <span className="text-[#667085]">{linkedQuestion.topic}</span>
                      </div>
                      <MathText text={linkedQuestion.stem} />
                      {linkedQuestion.boxKind !== 'none' &&
                        linkedQuestion.boxContent.trim() && (
                          <div className="mt-3 rounded-lg border border-slate-300 bg-white p-3.5 text-[14.5px]">
                            <div className="mb-1.5 text-center font-bold">
                              &lt; {linkedQuestion.boxKind} &gt;
                            </div>
                            <MathText text={linkedQuestion.boxContent} />
                          </div>
                        )}
                      {linkedQuestion.type === 'multiple_choice' &&
                        linkedQuestion.choices.length > 0 && (
                          <div className="mt-3.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[15px]">
                            {linkedQuestion.choices.map((c, idx) => (
                              <span key={idx} className="inline-flex items-baseline gap-1.5">
                                <strong>{CIRCLED_NUMBERS[idx]}</strong>
                                <MathText text={c} inline />
                              </span>
                            ))}
                          </div>
                        )}
                    </div>
                  </div>
                ) : editorTab === 'solution' ? (
                  <div className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-sm font-bold text-[#172033]">정답</label>
                      <input
                        type="text"
                        value={linkedQuestion.answer}
                        onChange={(e) => updateLinkedQuestion({ answer: e.target.value })}
                        className="w-full rounded-[10px] border border-[#e3e9f1] px-3.5 py-2.5 text-[15px] font-bold text-[#1d4ed8] outline-none focus:border-[#1d4ed8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-bold text-[#172033]">
                        단계별 해설
                      </label>
                      <textarea
                        rows={5}
                        value={linkedQuestion.explanation}
                        onChange={(e) =>
                          updateLinkedQuestion({ explanation: e.target.value })
                        }
                        className="w-full rounded-[10px] border border-[#e3e9f1] p-3.5 font-mono text-[14.5px] leading-7 text-[#172033] outline-none focus:border-[#1d4ed8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-bold text-[#172033]">힌트</label>
                      <input
                        type="text"
                        value={linkedQuestion.hint}
                        onChange={(e) => updateLinkedQuestion({ hint: e.target.value })}
                        className="w-full rounded-[10px] border border-[#e3e9f1] px-3.5 py-2.5 text-[14.5px] text-[#172033] outline-none focus:border-[#1d4ed8]"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 rounded-[12px] border border-[#e3e9f1] bg-[#fafbfc] p-5 text-[15.5px] leading-7">
                    <div className="flex items-start gap-2">
                      <span className="text-base font-extrabold text-[#1d4ed8]">
                        {linkedQuestion.number}.
                      </span>
                      <div className="flex-1">
                        <MathText text={linkedQuestion.stem} />
                      </div>
                    </div>
                    {linkedQuestion.boxKind !== 'none' &&
                      linkedQuestion.boxContent.trim() && (
                        <div className="rounded-lg border border-slate-400 bg-white p-4 text-[14.5px]">
                          <div className="mb-1.5 text-center font-bold">
                            &lt; {linkedQuestion.boxKind} &gt;
                          </div>
                          <MathText text={linkedQuestion.boxContent} />
                        </div>
                      )}
                    {linkedQuestion.type === 'multiple_choice' &&
                      linkedQuestion.choices.length > 0 && (
                        <div className="grid grid-cols-2 gap-2.5 pt-1 text-[15px] sm:grid-cols-3">
                          {linkedQuestion.choices.map((c, idx) => (
                            <div key={idx} className="flex items-baseline gap-1.5">
                              <strong>{CIRCLED_NUMBERS[idx]}</strong>
                              <MathText text={c} inline />
                            </div>
                          ))}
                        </div>
                      )}
                    <div className="rounded-lg bg-[#eff6ff] p-4 text-[14.5px]">
                      <div className="font-extrabold text-[#1d4ed8]">
                        [정답] <MathText text={linkedQuestion.answer || '-'} inline />
                      </div>
                      {linkedQuestion.explanation && (
                        <div className="mt-2.5 text-[#172033]">
                          <MathText text={linkedQuestion.explanation} />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <p className="mt-4 text-center text-sm text-[#667085]">
        업로드한 파일은 OCR 처리 및 브라우저 편집 용도로만 사용되며 외부에 공개되지 않습니다.
      </p>
    </section>
  );
}
