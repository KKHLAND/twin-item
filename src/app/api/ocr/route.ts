import { NextResponse } from 'next/server';
import { generateGeminiJson, resolveGeminiConfig } from '@/lib/gemini';
import { demoOcrQuestion } from '@/lib/demo-data';
import { extractScore, hasChoiceMarkers } from '@/lib/math-render';
import type { DifficultyLevel, QuestionBoxKind, QuestionType } from '@/types/exam';

interface OcrRequest {
  imageDataUrl?: string;
  questionNumber?: number;
  demoMode?: boolean;
  model?: string;
}

interface OcrModelOutput {
  number?: number;
  stem?: string;
  boxKind?: QuestionBoxKind;
  boxContent?: string;
  type?: QuestionType;
  choices?: string[];
  score?: number;
  difficulty?: DifficultyLevel;
  topic?: string;
  answer?: string;
  explanation?: string;
  hint?: string;
}

const VALID_DIFFICULTIES: DifficultyLevel[] = ['기초', '기본', '중상', '심화', '킬러'];
const VALID_BOX_KINDS: QuestionBoxKind[] = ['none', '보기', '증명', '조건'];
const VALID_TYPES: QuestionType[] = ['multiple_choice', 'short_answer', 'essay'];

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as OcrRequest;
    const questionNumber =
      typeof body.questionNumber === 'number' && body.questionNumber > 0
        ? Math.round(body.questionNumber)
        : 1;
    const config = resolveGeminiConfig(request, body);

    if (config.demoMode) {
      return NextResponse.json({
        demoMode: true,
        question: demoOcrQuestion(questionNumber),
      });
    }

    if (!body.imageDataUrl) {
      return NextResponse.json(
        { error: 'OCR을 수행할 문항 이미지가 필요합니다.' },
        { status: 400 }
      );
    }

    const prompt = `당신은 한국 수학·과학 시험지 전문 정밀 OCR 및 해설 작성 AI입니다.
주어진 문항 이미지를 분석하여 정확한 KaTeX 호환 LaTeX 수식을 포함한 구조화 JSON으로 변환하세요.

규칙:
1. 인라인 수식은 $...$, 독립 블록 수식은 $$...$$로 표기하세요.
2. 발문(stem)에서 문항 번호(예: "1.")와 배점 표기(예: "[3점]")는 분리해 number, score 필드에 담으세요.
3. <보기>, [보기], <증명>, <조건> 박스가 있으면 boxKind("보기"|"증명"|"조건")와 boxContent에 넣고, 없으면 boxKind="none", boxContent=""로 설정하세요.
4. 객관식(①~⑤)이면 type="multiple_choice", choices에 기호(①~⑤)를 제외한 선택지 내용만 배열로 담으세요. 단답형이면 type="short_answer", 서술형이면 type="essay"로 설정하세요.
5. 직접 문제를 끝까지 풀어 검증된 answer, 단계별 explanation(LaTeX 포함), 학습용 hint, topic(단원명), difficulty("기초"|"기본"|"중상"|"심화"|"킬러")를 함께 작성하세요.

반드시 아래 JSON 구조만 반환하세요:
{
  "number": ${questionNumber},
  "stem": "...",
  "boxKind": "none",
  "boxContent": "",
  "type": "multiple_choice",
  "choices": ["...", "...", "...", "...", "..."],
  "score": 3,
  "difficulty": "기본",
  "topic": "단원명",
  "answer": "③",
  "explanation": "...",
  "hint": "..."
}`;

    const raw = await generateGeminiJson<OcrModelOutput>({
      apiKey: config.apiKey!,
      model: config.model,
      prompt,
      imageDataUrl: body.imageDataUrl,
      temperature: 0.15,
    });

    const stem = (raw.stem ?? '').trim();
    const detectedScore = extractScore(stem);
    const choices = Array.isArray(raw.choices)
      ? raw.choices.map((c) => String(c).trim()).filter(Boolean)
      : [];

    const inferredType: QuestionType = VALID_TYPES.includes(raw.type as QuestionType)
      ? (raw.type as QuestionType)
      : choices.length >= 2 || hasChoiceMarkers(stem)
        ? 'multiple_choice'
        : 'short_answer';

    return NextResponse.json({
      demoMode: false,
      question: {
        number:
          typeof raw.number === 'number' && raw.number > 0
            ? Math.round(raw.number)
            : questionNumber,
        stem,
        boxKind: VALID_BOX_KINDS.includes(raw.boxKind as QuestionBoxKind)
          ? (raw.boxKind as QuestionBoxKind)
          : 'none',
        boxContent: (raw.boxContent ?? '').trim(),
        type: inferredType,
        choices,
        score:
          typeof raw.score === 'number' && raw.score > 0
            ? raw.score
            : detectedScore ?? 3,
        difficulty: VALID_DIFFICULTIES.includes(raw.difficulty as DifficultyLevel)
          ? (raw.difficulty as DifficultyLevel)
          : '기본',
        topic: (raw.topic ?? '수학 일반').trim(),
        answer: String(raw.answer ?? '').trim(),
        explanation: (raw.explanation ?? '').trim(),
        hint: (raw.hint ?? '').trim(),
        ocrStatus: 'done' as const,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'OCR 처리 중 오류가 발생했습니다.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
