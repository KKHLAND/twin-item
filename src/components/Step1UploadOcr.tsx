'use client';

import { useCallback, useRef, useState } from 'react';
import {
  CheckCircle2,
  Crosshair,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  cropRegionFromDataUrl,
  generateSampleExamPage,
  renderImageFileToPage,
  renderPdfFileToPages,
} from '@/lib/canvas-utils';
import type { AISettings, ExamPage, ExamQuestion, NormalizedBBox, PageRegion } from '@/types/exam';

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

function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v));
}

export function Step1UploadOcr({
  pages,
  setPages,
  questions,
  aiSettings,
  onUpsertQuestionFromRegion,
  onGoNext,
  notify,
}: Step1UploadOcrProps) {
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [drawMode, setDrawMode] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<{ done: number; total: number } | null>(null);
  const [draftDrawBox, setDraftDrawBox] = useState<NormalizedBBox | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activePage = pages[activePageIndex] ?? pages[0] ?? null;
  const selectedRegion =
    activePage?.regions.find((r) => r.id === selectedRegionId) ?? null;

  const buildHeaders = useCallback((): HeadersInit => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (aiSettings.apiKey.trim()) {
      headers['x-gemini-api-key'] = aiSettings.apiKey.trim();
    }
    return headers;
  }, [aiSettings.apiKey]);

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
        notify('감지된 문항 영역이 없습니다. [영역 추가]로 직접 그려보세요.', 'info');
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
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
      {/* Empty Upload State */}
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
          className={`flex flex-col items-center justify-center rounded-[16px] border-2 border-dashed bg-white px-6 py-16 text-center transition ${
            isDragOver ? 'border-[#be1e2e] bg-[#fbf2f3]/60' : 'border-[#e3e9f1]'
          }`}
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#fbf2f3] text-[#be1e2e]">
            {isUploading ? (
              <Loader2 className="h-8 w-8 animate-spin" />
            ) : (
              <Upload className="h-8 w-8" />
            )}
          </div>
          <h2 className="mt-5 text-xl font-bold text-[#172033]">
            시험지 PDF 또는 이미지를 올려주세요
          </h2>
          <p className="mt-2 max-w-md text-sm text-[#667085]">
            고해상도 캔버스로 렌더링한 뒤 문항 영역을 자동 감지하거나 직접 지정하여
            LaTeX 수식까지 정밀 OCR할 수 있습니다.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-[10px] bg-[#be1e2e] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#921825] disabled:opacity-50"
            >
              <FileText className="h-4 w-4" />
              PDF / 이미지 파일 선택
            </button>
            <button
              type="button"
              disabled={isUploading}
              onClick={handleLoadSample}
              className="inline-flex items-center gap-2 rounded-[10px] border border-[#2f68c5] bg-[#f1f5fd] px-5 py-2.5 text-sm font-semibold text-[#2f68c5] transition hover:bg-[#2f68c5] hover:text-white disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              샘플 시험지 불러오기 (2026 수능 수학)
            </button>
          </div>

          <p className="mt-4 text-xs text-[#667085]">
            지원 형식: PDF (다중 페이지) · PNG · JPG · WebP
          </p>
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
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Interactive Canvas & Toolbar */}
          <div className="space-y-3 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[#e3e9f1] bg-white px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#e3e9f1] bg-white px-3 py-1.5 text-xs font-semibold text-[#172033] transition hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  파일 추가
                </button>
                <button
                  type="button"
                  disabled={isDetecting}
                  onClick={handleDetectRegions}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#2f68c5] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#2454a3] disabled:opacity-50"
                >
                  {isDetecting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  AI 문항 자동 감지
                </button>
                <button
                  type="button"
                  onClick={() => setDrawMode((m) => !m)}
                  className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition ${
                    drawMode
                      ? 'border-[#be1e2e] bg-[#fbf2f3] text-[#be1e2e]'
                      : 'border-[#e3e9f1] bg-white text-[#172033] hover:bg-slate-50'
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  {drawMode ? '영역 그리는 중 (드래그)' : '영역 추가'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!selectedRegion || Boolean(ocrProgress)}
                  onClick={() => selectedRegion && void runOcrForRegions([selectedRegion])}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#be1e2e] bg-[#fbf2f3] px-3 py-1.5 text-xs font-semibold text-[#be1e2e] transition hover:bg-[#be1e2e] hover:text-white disabled:opacity-40"
                >
                  <ScanLine className="h-3.5 w-3.5" />
                  선택 문항 OCR
                </button>
                <button
                  type="button"
                  disabled={activePage.regions.length === 0 || Boolean(ocrProgress)}
                  onClick={() => void runOcrForRegions(activePage.regions)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#be1e2e] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#921825] disabled:opacity-40"
                >
                  {ocrProgress ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      OCR ({ocrProgress.done}/{ocrProgress.total})
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      전체 일괄 OCR ({activePage.regions.length})
                    </>
                  )}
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

            {/* Page Switcher Tabs */}
            {pages.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {pages.map((page, idx) => (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => {
                      setActivePageIndex(idx);
                      setSelectedRegionId(page.regions[0]?.id ?? null);
                    }}
                    className={`flex shrink-0 items-center gap-2 rounded-[10px] border px-3 py-1.5 text-xs font-medium transition ${
                      idx === activePageIndex
                        ? 'border-[#be1e2e] bg-[#fbf2f3] text-[#be1e2e]'
                        : 'border-[#e3e9f1] bg-white text-[#667085] hover:bg-slate-50'
                    }`}
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    {page.name} ({page.regions.length})
                  </button>
                ))}
              </div>
            )}

            {/* Interactive Bounding Box Canvas */}
            <div className="overflow-hidden rounded-[16px] border border-[#e3e9f1] bg-slate-100 p-3">
              <div
                ref={stageRef}
                onPointerDown={handleStagePointerDown}
                onPointerMove={handleStagePointerMove}
                onPointerUp={handleStagePointerUp}
                className={`relative mx-auto w-full max-w-[820px] select-none overflow-hidden rounded-lg bg-white shadow-md ${
                  drawMode ? 'cursor-crosshair' : 'cursor-default'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activePage.dataUrl}
                  alt={activePage.name}
                  draggable={false}
                  className="block h-auto w-full select-none"
                />

                {/* Existing regions */}
                {activePage.regions.map((region) => {
                  const [x1, y1, x2, y2] = region.bbox;
                  const isSelected = region.id === selectedRegionId;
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
                          ? 'z-20 cursor-move border-[#be1e2e] bg-[#be1e2e]/10 shadow-sm'
                          : isDone
                            ? 'z-10 cursor-pointer border-emerald-600/80 bg-emerald-500/10 hover:bg-emerald-500/15'
                            : 'z-10 cursor-pointer border-[#2f68c5]/80 bg-[#2f68c5]/8 hover:bg-[#2f68c5]/15'
                      }`}
                    >
                      <div
                        className={`absolute -top-6 left-0 flex items-center gap-1 rounded-t-md px-2 py-0.5 text-[11px] font-bold text-white shadow ${
                          isSelected
                            ? 'bg-[#be1e2e]'
                            : isDone
                              ? 'bg-emerald-600'
                              : 'bg-[#2f68c5]'
                        }`}
                      >
                        <span>{region.number}번</span>
                        {region.status === 'processing' && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                        {region.status === 'done' && <CheckCircle2 className="h-3 w-3" />}
                      </div>

                      {isSelected &&
                        !drawMode &&
                        HANDLES.map((h) => (
                          <div
                            key={h.id}
                            onPointerDown={(e) => handleRegionPointerDown(e, region, h.id)}
                            style={{ cursor: h.cursor }}
                            className={`absolute h-3 w-3 rounded-full border-2 border-[#be1e2e] bg-white shadow ${h.className}`}
                          />
                        ))}
                    </div>
                  );
                })}

                {/* Active drawing draft box */}
                {draftDrawBox && (
                  <div
                    style={{
                      left: `${draftDrawBox[0] * 100}%`,
                      top: `${draftDrawBox[1] * 100}%`,
                      width: `${(draftDrawBox[2] - draftDrawBox[0]) * 100}%`,
                      height: `${(draftDrawBox[3] - draftDrawBox[1]) * 100}%`,
                    }}
                    className="pointer-events-none absolute z-30 rounded-md border-2 border-dashed border-[#be1e2e] bg-[#be1e2e]/15"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Right: Detected Regions Inspector */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-[16px] border border-[#e3e9f1] bg-white p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#172033]">
                  감지된 문항 영역 ({activePage.regions.length})
                </h3>
                <span className="text-xs text-[#667085]">
                  OCR 완료 {questions.length}문항
                </span>
              </div>

              {activePage.regions.length === 0 ? (
                <p className="mt-4 rounded-[10px] bg-[#fafbfc] p-4 text-center text-xs leading-relaxed text-[#667085]">
                  상단의 <strong>[AI 문항 자동 감지]</strong>를 누르거나{' '}
                  <strong>[영역 추가]</strong>로 문항 영역을 직접 드래그해 지정하세요.
                </p>
              ) : (
                <div className="mt-3 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
                  {activePage.regions.map((region) => {
                    const isSelected = region.id === selectedRegionId;
                    return (
                      <div
                        key={region.id}
                        onClick={() => setSelectedRegionId(region.id)}
                        className={`cursor-pointer rounded-[12px] border p-2.5 transition ${
                          isSelected
                            ? 'border-[#be1e2e] bg-[#fbf2f3]/60'
                            : 'border-[#e3e9f1] bg-[#fafbfc] hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#172033] text-xs font-bold text-white">
                              {region.number}
                            </span>
                            <span className="text-xs font-semibold text-[#172033]">
                              {region.status === 'done'
                                ? 'OCR 완료'
                                : region.status === 'processing'
                                  ? '인식 중...'
                                  : region.status === 'error'
                                    ? '인식 실패'
                                    : 'OCR 대기'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void runOcrForRegions([region]);
                              }}
                              className="rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-[#2f68c5] ring-1 ring-[#e3e9f1] hover:bg-[#f1f5fd]"
                            >
                              OCR
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteRegion(region.id);
                              }}
                              className="rounded-md p-1 text-[#667085] hover:bg-red-50 hover:text-[#be1e2e]"
                              aria-label="영역 삭제"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {region.croppedDataUrl && (
                          <div className="mt-2 overflow-hidden rounded-lg border border-[#e3e9f1] bg-white p-1.5">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={region.croppedDataUrl}
                              alt={`${region.number}번 크롭 미리보기`}
                              className="max-h-28 w-full object-contain"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {questions.length > 0 && (
                <button
                  type="button"
                  onClick={onGoNext}
                  className="mt-4 w-full rounded-[10px] bg-[#172033] py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
                >
                  2단계: 문항·수식 편집으로 이동 ({questions.length}문항) →
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
