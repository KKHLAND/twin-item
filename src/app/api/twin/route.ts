import { NextResponse } from 'next/server';
import { generateGeminiJson, resolveGeminiConfig } from '@/lib/gemini';
import { demoGenerateTwins } from '@/lib/demo-data';
import {
  TWIN_INTENSITY_META,
  type DifficultyLevel,
  type ExamQuestion,
  type QuestionBoxKind,
  type QuestionType,
  type TwinCandidate,
  type TwinIntensity,
} from '@/types/exam';

interface TwinRequest {
  question?: ExamQuestion;
  intensity?: TwinIntensity;
  targetDifficulty?: DifficultyLevel | 'auto';
  count?: number;
  customPrompt?: string;
  demoMode?: boolean;
  model?: string;
}

const VALID_INTENSITIES: TwinIntensity[] = ['numeric', 'condition', 'advanced', 'basic'];
const VALID_DIFFICULTIES: DifficultyLevel[] = ['기초', '기본', '중상', '심화', '킬러'];
const VALID_BOX_KINDS: QuestionBoxKind[] = ['none', '보기', '증명', '조건'];
const VALID_TYPES: QuestionType[] = ['multiple_choice', 'short_answer', 'essay'];

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as TwinRequest;
    if (!body.question || !body.question.stem) {
      return NextResponse.json(
        { error: '쌍둥이 문항을 생성할 원본 문항이 필요합니다.' },
        { status: 400 }
      );
    }

    const intensity: TwinIntensity = VALID_INTENSITIES.includes(
      body.intensity as TwinIntensity
    )
      ? (body.intensity as TwinIntensity)
      : 'numeric';
    const targetDifficulty =
      body.targetDifficulty && VALID_DIFFICULTIES.includes(body.targetDifficulty as DifficultyLevel)
        ? (body.targetDifficulty as DifficultyLevel)
        : 'auto';
    const count = Math.max(1, Math.min(3, Math.round(body.count ?? 2)));
    const config = resolveGeminiConfig(request, body);

    if (config.demoMode) {
      return NextResponse.json({
        demoMode: true,
        candidates: demoGenerateTwins(
          body.question,
          intensity,
          targetDifficulty,
          count,
          body.customPrompt
        ),
      });
    }

    const intensityInfo = TWIN_INTENSITY_META[intensity];
    const prompt = `당신은 대한민국 수능·모의고사 출제위원급 수학/과학 쌍둥이 문항 출제 전문가입니다.
아래 원본 문항을 바탕으로 교육과정·단원·출제 의도가 일치하는 새로운 쌍둥이 변형 문항 ${count}개를 생성하세요.

[원본 문항]
- 단원: ${body.question.topic}
- 유형: ${body.question.type}
- 배점: ${body.question.score}점 / 난이도: ${body.question.difficulty}
- 발문: ${body.question.stem}
- 박스(${body.question.boxKind}): ${body.question.boxContent || '없음'}
- 선택지: ${body.question.choices.join(' | ') || '없음'}
- 원본 정답: ${body.question.answer}
- 원본 해설: ${body.question.explanation}

[변형 설정]
- 변형 강도: ${intensityInfo.label} (${intensityInfo.description})
- 목표 난이도: ${targetDifficulty === 'auto' ? `원본(${body.question.difficulty})과 유사하게 유지` : targetDifficulty}
- 교사 추가 요청: ${body.customPrompt?.trim() || '없음'}

[필수 품질 규칙]
1. 수학적으로 완벽하게 검산된 정답과 단계별 해설을 제공하세요. 계산 오류나 모순된 조건은 절대 금지입니다.
2. 객관식인 경우 5개 선택지 중 정확히 1개만 정답이어야 하며, 오답 선택지는 그럴듯한 오개념을 반영하고 중복되지 않게 구성하세요.
3. 수식은 모두 KaTeX 호환 LaTeX($...$, $$...$$)로 작성하세요.
4. 각 후보마다 변형 의도(rationale)를 한 문장으로 설명하세요.

아래 JSON 형식만 반환하세요:
{
  "candidates": [
    {
      "stem": "...",
      "boxKind": "none",
      "boxContent": "",
      "type": "${body.question.type}",
      "choices": ["...", "...", "...", "...", "..."],
      "score": ${body.question.score},
      "difficulty": "${targetDifficulty === 'auto' ? body.question.difficulty : targetDifficulty}",
      "topic": "${body.question.topic}",
      "answer": "③",
      "explanation": "...",
      "hint": "...",
      "rationale": "..."
    }
  ]
}`;

    const raw = await generateGeminiJson<{ candidates?: Partial<TwinCandidate>[] }>({
      apiKey: config.apiKey!,
      model: config.model,
      prompt,
      temperature: 0.45,
    });

    const candidates: TwinCandidate[] = (raw.candidates ?? [])
      .filter((c) => typeof c.stem === 'string' && c.stem.trim().length > 0)
      .slice(0, count)
      .map((c, idx) => ({
        id: `twin-${body.question!.id}-${Date.now()}-${idx}`,
        stem: c.stem!.trim(),
        boxKind: VALID_BOX_KINDS.includes(c.boxKind as QuestionBoxKind)
          ? (c.boxKind as QuestionBoxKind)
          : 'none',
        boxContent: (c.boxContent ?? '').trim(),
        type: VALID_TYPES.includes(c.type as QuestionType)
          ? (c.type as QuestionType)
          : body.question!.type,
        choices: Array.isArray(c.choices)
          ? c.choices.map((item) => String(item).trim()).filter(Boolean)
          : [],
        score: typeof c.score === 'number' && c.score > 0 ? c.score : body.question!.score,
        difficulty: VALID_DIFFICULTIES.includes(c.difficulty as DifficultyLevel)
          ? (c.difficulty as DifficultyLevel)
          : body.question!.difficulty,
        topic: (c.topic ?? body.question!.topic).trim(),
        answer: String(c.answer ?? '').trim(),
        explanation: (c.explanation ?? '').trim(),
        hint: (c.hint ?? '').trim(),
        intensity,
        rationale: (c.rationale ?? `${intensityInfo.label} 적용`).trim(),
      }));

    if (candidates.length === 0) {
      throw new Error('생성된 쌍둥이 문항 후보가 비어 있습니다.');
    }

    return NextResponse.json({
      demoMode: false,
      candidates,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : '쌍둥이 문항 생성 중 오류가 발생했습니다.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
