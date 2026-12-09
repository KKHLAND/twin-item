'use client';

import type { ExamPage, NormalizedBBox, PageRegion } from '@/types/exam';
import { SAMPLE_REGION_BOXES } from '@/lib/demo-data';

/**
 * High-DPI scale calculation extracted from REA_ANALYSIS.md:
 * scale = min(3, 2400/width, sqrt(14e6/area))
 */
export function computeRenderScale(width: number, height: number): number {
  const area = Math.max(1, width * height);
  return Math.min(3, 2400 / Math.max(1, width), Math.sqrt(14_000_000 / area));
}

/**
 * Crops a normalized bounding box [x1, y1, x2, y2] from a page image with 0.8% padding.
 */
export async function cropRegionFromDataUrl(
  dataUrl: string,
  bbox: NormalizedBBox,
  paddingRatio = 0.008
): Promise<string> {
  const img = await loadHtmlImage(dataUrl);
  const [rawX1, rawY1, rawX2, rawY2] = bbox;

  const x1 = Math.max(0, Math.min(rawX1, rawX2) - paddingRatio);
  const y1 = Math.max(0, Math.min(rawY1, rawY2) - paddingRatio);
  const x2 = Math.min(1, Math.max(rawX1, rawX2) + paddingRatio);
  const y2 = Math.min(1, Math.max(rawY1, rawY2) + paddingRatio);

  const sx = Math.round(x1 * img.naturalWidth);
  const sy = Math.round(y1 * img.naturalHeight);
  const sw = Math.max(16, Math.round((x2 - x1) * img.naturalWidth));
  const sh = Math.max(16, Math.round((y2 - y1) * img.naturalHeight));

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  return canvas.toDataURL('image/png', 1);
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지를 불러오지 못했습니다.'));
    img.src = src;
  });
}

export async function renderImageFileToPage(
  file: File,
  startIndex: number
): Promise<ExamPage> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('이미지 파일 읽기에 실패했습니다.'));
    reader.readAsDataURL(file);
  });

  const img = await loadHtmlImage(rawUrl);
  const scale = Math.min(1, computeRenderScale(img.naturalWidth, img.naturalHeight));
  const width = Math.round(img.naturalWidth * scale);
  const height = Math.round(img.naturalHeight * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return {
    id: `page-${Date.now()}-${startIndex}`,
    index: startIndex,
    name: file.name,
    width,
    height,
    dataUrl: canvas.toDataURL('image/png', 1),
    regions: [],
  };
}

export async function renderPdfFileToPages(
  file: File,
  startIndex: number
): Promise<ExamPage[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
  const pdfDoc = await loadingTask.promise;

  const pages: ExamPage[] = [];
  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = computeRenderScale(baseViewport.width, baseViewport.height);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;

    pages.push({
      id: `page-${Date.now()}-${startIndex + p - 1}`,
      index: startIndex + p - 1,
      name: `${file.name} (p.${p})`,
      width: canvas.width,
      height: canvas.height,
      dataUrl: canvas.toDataURL('image/png', 1),
      regions: [],
    });
  }

  return pages;
}

/**
 * Generates an authentic Korean CSAT 2-column math sample exam sheet on canvas
 * with pre-aligned normalized bounding boxes for zero-config tutorial testing.
 */
export async function generateSampleExamPage(): Promise<ExamPage> {
  const width = 1240;
  const height = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Subtle top border & CSAT header
  ctx.strokeStyle = '#172033';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(56, 52, width - 112, 186);

  ctx.fillStyle = '#172033';
  ctx.font = '600 22px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('2026학년도 대학수학능력시험 모의평가 문제지 (샘플)', width / 2, 104);

  ctx.font = '800 44px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
  ctx.fillText('수 학  영 역', width / 2, 166);

  // Badge on left
  ctx.lineWidth = 2;
  ctx.strokeRect(80, 74, 150, 56);
  ctx.font = '700 22px "Malgun Gothic", sans-serif';
  ctx.fillText('제 2 교시', 155, 110);

  // Badge on right
  ctx.strokeRect(width - 230, 74, 150, 56);
  ctx.font = '700 20px "Malgun Gothic", sans-serif';
  ctx.fillText('홀수형', width - 155, 110);

  ctx.font = '500 18px "Malgun Gothic", sans-serif';
  ctx.fillStyle = '#475467';
  ctx.fillText('5지선다형 (1~3번) · 단답형 (4번)  |  총 4문항 (샘플)', width / 2, 214);

  // Center vertical divider line
  ctx.strokeStyle = '#98a2b3';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(width / 2, 280);
  ctx.lineTo(width / 2, height - 110);
  ctx.stroke();

  // Footer
  ctx.fillStyle = '#667085';
  ctx.font = '500 18px "Malgun Gothic", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('1 / 1  —  twin-item 샘플 시험지', width / 2, height - 56);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#172033';

  // Helper to draw question text lines
  const drawLines = (
    x: number,
    y: number,
    lines: string[],
    font = '500 24px "Malgun Gothic", sans-serif',
    lineHeight = 40
  ) => {
    ctx.font = font;
    lines.forEach((line, idx) => {
      ctx.fillText(line, x, y + idx * lineHeight);
    });
  };

  // Q1 (top-left)
  drawLines(
    84,
    350,
    [
      '1. 다음 식의 값을 구하시오. [2점]',
      '',
      '        ( ∛2 )⁶ × 2⁻¹ + log₂ 8',
      '',
      '① 3      ② 4      ③ 5      ④ 6      ⑤ 7',
    ],
    '500 25px "Malgun Gothic", sans-serif',
    48
  );

  // Q2 (bottom-left)
  drawLines(
    84,
    975,
    [
      '2. 함수 f(x) = x³ - 3x² + 2x + 5 에 대하여',
      '   곡선 y = f(x) 위의 점 (2, 5)에서의',
      '   접선의 기울기를 구하시오. [3점]',
      '',
      '① 1      ② 2      ③ 3      ④ 4      ⑤ 5',
    ],
    '500 24px "Malgun Gothic", sans-serif',
    46
  );

  // Q3 (top-right)
  drawLines(
    654,
    350,
    [
      '3. 최고차항의 계수가 1인 삼차함수 f(x)가',
      '   f(0) = 0, f\'(1) = 0, f\'(-1) = 0 을',
      '   만족시킬 때, <보기>에서 옳은 것만을',
      '   있는 대로 고른 것은? [4점]',
    ],
    '500 23px "Malgun Gothic", sans-serif',
    40
  );

  // <보기> box for Q3
  ctx.strokeStyle = '#344054';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(664, 535, 492, 235);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(855, 520, 110, 30);
  ctx.fillStyle = '#172033';
  ctx.font = '700 21px "Malgun Gothic", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('< 보 기 >', 910, 542);
  ctx.textAlign = 'left';

  drawLines(
    684,
    588,
    [
      'ㄱ. f(x) = x³ - 3x 이다.',
      'ㄴ. x = 1에서 극솟값 -2를 갖는다.',
      'ㄷ. 방정식 f(x) = 2의 서로 다른',
      '    실근의 개수는 2이다.',
    ],
    '500 21px "Malgun Gothic", sans-serif',
    40
  );

  drawLines(
    654,
    820,
    ['① ㄱ       ② ㄱ, ㄴ       ③ ㄱ, ㄷ', '④ ㄴ, ㄷ   ⑤ ㄱ, ㄴ, ㄷ'],
    '500 22px "Malgun Gothic", sans-serif',
    42
  );

  // Q4 (bottom-right)
  drawLines(
    654,
    1045,
    [
      '4. 공차가 3인 등차수열 {aₙ}에 대하여',
      '   a₂ + a₅ = 27 일 때,',
      '   a₈ 의 값을 구하시오. [3점]',
      '',
      '   [단답형]  답 :  ____________',
    ],
    '500 24px "Malgun Gothic", sans-serif',
    48
  );

  const dataUrl = canvas.toDataURL('image/png', 1);

  const regions: PageRegion[] = await Promise.all(
    SAMPLE_REGION_BOXES.map(async (bbox, idx) => {
      const croppedDataUrl = await cropRegionFromDataUrl(dataUrl, bbox);
      return {
        id: `sample-region-${idx + 1}`,
        pageIndex: 0,
        number: idx + 1,
        bbox,
        croppedDataUrl,
        status: 'idle',
      };
    })
  );

  return {
    id: `sample-page-${Date.now()}`,
    index: 0,
    name: '2026_수능_수학_샘플.pdf (p.1)',
    width,
    height,
    dataUrl,
    regions,
  };
}
