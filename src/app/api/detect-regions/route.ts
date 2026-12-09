import { NextResponse } from 'next/server';
import { generateGeminiJson, resolveGeminiConfig } from '@/lib/gemini';
import { SAMPLE_REGION_BOXES } from '@/lib/demo-data';
import type { NormalizedBBox } from '@/types/exam';

interface DetectRequest {
  imageDataUrl?: string;
  demoMode?: boolean;
  model?: string;
}

interface RawRegionItem {
  number?: number;
  bbox?: number[];
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function sortReadingOrder(regions: Array<{ number: number; bbox: NormalizedBBox }>) {
  return [...regions].sort((a, b) => {
    const aCenterX = (a.bbox[0] + a.bbox[2]) / 2;
    const bCenterX = (b.bbox[0] + b.bbox[2]) / 2;
    const aCol = aCenterX < 0.5 ? 0 : 1;
    const bCol = bCenterX < 0.5 ? 0 : 1;
    if (aCol !== bCol) return aCol - bCol;
    return a.bbox[1] - b.bbox[1];
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as DetectRequest;
    const config = resolveGeminiConfig(request, body);

    if (config.demoMode) {
      return NextResponse.json({
        demoMode: true,
        regions: SAMPLE_REGION_BOXES.map((bbox, idx) => ({
          number: idx + 1,
          bbox,
        })),
      });
    }

    if (!body.imageDataUrl) {
      return NextResponse.json(
        { error: '시험지 페이지 이미지가 필요합니다.' },
        { status: 400 }
      );
    }

    const prompt = `당신은 한국 수능·모의고사·내신 시험지 레이아웃 분석 전문가입니다.
주어진 시험지 페이지 이미지에서 개별 문항(문제 번호, 발문, <보기>, 그림/그래프, 선택지 ①~⑤ 포함)의 경계 상자(bounding box)를 모두 찾으세요.

규칙:
1. 각 좌표는 [x1, y1, x2, y2] 순서의 정규화 비율(0.0 ~ 1.0)입니다. (x1 < x2, y1 < y2)
2. 시험지 상단 헤더(시험명, 영역명, 성명 칸)와 하단 페이지 번호는 제외하세요.
3. 2단 시험지인 경우 왼쪽 단 위→아래, 그다음 오른쪽 단 위→아래 순으로 정렬하세요.
4. 아래 JSON 스키마만 반환하세요:
{
  "regions": [
    { "number": 1, "bbox": [0.05, 0.18, 0.48, 0.49] }
  ]
}`;

    const raw = await generateGeminiJson<{ regions?: RawRegionItem[] }>({
      apiKey: config.apiKey!,
      model: config.model,
      prompt,
      imageDataUrl: body.imageDataUrl,
      temperature: 0.1,
    });

    const parsed = (raw.regions ?? [])
      .filter((item) => Array.isArray(item.bbox) && item.bbox.length === 4)
      .map((item, idx) => {
        const [rawX1, rawY1, rawX2, rawY2] = item.bbox!;
        const x1 = clamp01(Math.min(rawX1, rawX2));
        const y1 = clamp01(Math.min(rawY1, rawY2));
        const x2 = clamp01(Math.max(rawX1, rawX2));
        const y2 = clamp01(Math.max(rawY1, rawY2));
        return {
          number: typeof item.number === 'number' && item.number > 0 ? Math.round(item.number) : idx + 1,
          bbox: [x1, y1, x2, y2] as NormalizedBBox,
        };
      })
      .filter((r) => r.bbox[2] - r.bbox[0] >= 0.04 && r.bbox[3] - r.bbox[1] >= 0.04);

    return NextResponse.json({
      demoMode: false,
      regions: sortReadingOrder(parsed),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '영역 자동 감지 중 오류가 발생했습니다.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
