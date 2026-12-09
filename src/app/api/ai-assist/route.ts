import { NextResponse } from 'next/server';
import { generateGeminiJson, resolveGeminiConfig } from '@/lib/gemini';
import { demoAiAssist } from '@/lib/demo-data';
import type { ExamQuestion } from '@/types/exam';

interface AssistRequest {
  question?: ExamQuestion;
  action?: 'explanation' | 'hint' | 'refine';
  instruction?: string;
  demoMode?: boolean;
  model?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as AssistRequest;
    if (!body.question || !body.question.stem) {
      return NextResponse.json({ error: '문항 내용이 필요합니다.' }, { status: 400 });
    }

    const action = body.action ?? 'explanation';
    const config = resolveGeminiConfig(request, body);

    if (config.demoMode) {
      return NextResponse.json({
        demoMode: true,
        ...demoAiAssist(body.question, action, body.instruction),
      });
    }

    const actionPromptMap: Record<'explanation' | 'hint' | 'refine', string> = {
      explanation:
        '학생이 이해하기 쉬운 단계별 정석 해설(explanation)과 검산된 정답(answer)을 작성하세요. 수식은 KaTeX LaTeX($...$, $$...$$)로 표기하세요. JSON: { "answer": "...", "explanation": "...", "note": "AI 해설 생성 완료" }',
      hint: '정답을 직접 노출하지 않으면서 첫 풀이 방향을 열어주는 친절한 힌트(hint)를 1~2문장으로 작성하세요. 수식은 LaTeX로 표기하세요. JSON: { "hint": "...", "note": "AI 힌트 생성 완료" }',
      refine:
        '교사의 요청에 따라 문항 발문(stem)과 보기(boxContent), 해설(explanation)을 수능·내신 출제 어조에 맞게 다듬어 주세요. JSON: { "stem": "...", "boxContent": "...", "explanation": "...", "note": "AI 문항 다듬기 완료" }',
    };

    const prompt = `당신은 한국 수학/과학 교사를 돕는 AI 문항 조교입니다.

[문항 정보]
- 발문: ${body.question.stem}
- 박스(${body.question.boxKind}): ${body.question.boxContent || '없음'}
- 선택지: ${body.question.choices.join(' | ') || '없음'}
- 현재 정답: ${body.question.answer || '미입력'}
- 현재 해설: ${body.question.explanation || '미입력'}
- 교사 추가 지시: ${body.instruction?.trim() || '없음'}

[수행 작업]
${actionPromptMap[action]}`;

    const raw = await generateGeminiJson<{
      answer?: string;
      explanation?: string;
      hint?: string;
      stem?: string;
      boxContent?: string;
      note?: string;
    }>({
      apiKey: config.apiKey!,
      model: config.model,
      prompt,
      temperature: 0.25,
    });

    return NextResponse.json({
      demoMode: false,
      ...raw,
      note: raw.note || 'AI 보조 작업 완료',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI 보조 요청 중 오류가 발생했습니다.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
