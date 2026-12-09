import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

interface TestConnectionRequest {
  model?: string;
}

function formatFriendlyError(rawMessage: string, model: string): string {
  const lower = rawMessage.toLowerCase();
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('unauthorized') ||
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('permission_denied')
  ) {
    return 'API 키가 유효하지 않거나 권한이 없습니다. Google AI Studio에서 키를 다시 확인해 주세요.';
  }
  if (lower.includes('not found') || lower.includes('404') || lower.includes('is not supported')) {
    return `선택한 모델("${model}")을 현재 API 키/계정에서 사용할 수 없습니다. 다른 모델(예: gemini-4-hydrogen 또는 gemini-2.5-flash)을 선택해 보세요.`;
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return 'API 요청 한도(Quota)를 초과했습니다. 잠시 후 다시 시도하거나 Google AI Studio의 사용량·결제 설정을 확인해 주세요.';
  }
  return rawMessage || 'Gemini API 연결 테스트 중 오류가 발생했습니다.';
}

export async function POST(request: Request) {
  let requestedModel = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';

  try {
    const body = (await request.json().catch(() => ({}))) as TestConnectionRequest;
    const headerKey = request.headers.get('x-gemini-api-key')?.trim() || '';
    const envKey = process.env.GEMINI_API_KEY?.trim() || '';
    const apiKey = headerKey || envKey;
    const keySource: 'client' | 'server' = headerKey ? 'client' : 'server';

    if (typeof body.model === 'string' && body.model.trim()) {
      requestedModel = body.model.trim();
    }

    if (!apiKey) {
      return NextResponse.json(
        {
          ok: false,
          error:
            '입력된 API 키가 없으며 서버(.env.local)에도 GEMINI_API_KEY가 설정되어 있지 않습니다. Google AI Studio에서 API 키를 발급받아 입력해 주세요.',
        },
        { status: 400 }
      );
    }

    const startedAt = Date.now();
    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: requestedModel,
      contents: 'Reply with OK',
      config: {
        temperature: 0,
        maxOutputTokens: 16,
      },
    });

    const latencyMs = Date.now() - startedAt;
    const reply = (response.text ?? 'OK').trim();

    return NextResponse.json({
      ok: true,
      model: requestedModel,
      keySource,
      latencyMs,
      reply,
    });
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      {
        ok: false,
        error: formatFriendlyError(raw, requestedModel),
      },
      { status: 502 }
    );
  }
}
