import { GoogleGenAI } from '@google/genai';

export interface GeminiRuntimeConfig {
  apiKey: string | null;
  model: string;
  demoMode: boolean;
}

export function resolveGeminiConfig(
  request: Request,
  body: { model?: string; demoMode?: boolean }
): GeminiRuntimeConfig {
  const headerKey = request.headers.get('x-gemini-api-key')?.trim() || '';
  const envKey = process.env.GEMINI_API_KEY?.trim() || '';
  const apiKey = headerKey || envKey || null;
  const model =
    (typeof body.model === 'string' && body.model.trim()) ||
    process.env.GEMINI_MODEL?.trim() ||
    'gemini-4-hydrogen';
  const demoMode = Boolean(body.demoMode) || !apiKey;

  return { apiKey, model, demoMode };
}

export function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

export function extractJson<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  try {
    return JSON.parse(candidate) as T;
  } catch {
    const firstBrace = candidate.indexOf('{');
    const firstBracket = candidate.indexOf('[');
    const startCandidates = [firstBrace, firstBracket].filter((i) => i >= 0);
    if (startCandidates.length === 0) {
      throw new Error('AI 응답에서 유효한 JSON을 찾지 못했습니다.');
    }
    const start = Math.min(...startCandidates);
    const end = Math.max(candidate.lastIndexOf('}'), candidate.lastIndexOf(']'));
    if (end <= start) {
      throw new Error('AI 응답 JSON이 완전하지 않습니다.');
    }
    return JSON.parse(candidate.slice(start, end + 1)) as T;
  }
}

export async function generateGeminiJson<T>(params: {
  apiKey: string;
  model: string;
  prompt: string;
  imageDataUrl?: string;
  temperature?: number;
}): Promise<T> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.imageDataUrl) {
    const parsed = parseDataUrl(params.imageDataUrl);
    if (!parsed) {
      throw new Error('올바른 이미지 데이터 URL 형식이 아닙니다.');
    }
    parts.push({ inlineData: parsed });
  }
  parts.push({ text: params.prompt });

  const response = await ai.models.generateContent({
    model: params.model,
    contents: [{ role: 'user', parts }],
    config: {
      temperature: params.temperature ?? 0.2,
      responseMimeType: 'application/json',
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error('Gemini API로부터 빈 응답을 받았습니다.');
  }

  return extractJson<T>(text);
}
