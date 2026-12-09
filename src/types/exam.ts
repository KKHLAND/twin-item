export type NormalizedBBox = [number, number, number, number]; // [x1, y1, x2, y2] in [0, 1]

export type QuestionType = 'multiple_choice' | 'short_answer' | 'essay';

export type DifficultyLevel = '기초' | '기본' | '중상' | '심화' | '킬러';

export type TwinIntensity = 'numeric' | 'condition' | 'advanced' | 'basic';

export type QuestionBoxKind = 'none' | '보기' | '증명' | '조건';

export interface PageRegion {
  id: string;
  pageIndex: number;
  number: number;
  bbox: NormalizedBBox;
  croppedDataUrl?: string;
  status: 'idle' | 'processing' | 'done' | 'error';
}

export interface ExamPage {
  id: string;
  index: number;
  name: string;
  width: number;
  height: number;
  dataUrl: string;
  regions: PageRegion[];
}

export interface ExamQuestion {
  id: string;
  number: number;
  pageIndex?: number;
  regionId?: string;
  sourceImageUrl?: string;
  figureDataUrl?: string;
  stem: string;
  boxKind: QuestionBoxKind;
  boxContent: string;
  type: QuestionType;
  choices: string[];
  score: number;
  difficulty: DifficultyLevel;
  topic: string;
  answer: string;
  explanation: string;
  hint: string;
  ocrStatus: 'idle' | 'processing' | 'done' | 'error';
}

export interface TwinCandidate {
  id: string;
  stem: string;
  boxKind: QuestionBoxKind;
  boxContent: string;
  type: QuestionType;
  choices: string[];
  score: number;
  difficulty: DifficultyLevel;
  topic: string;
  answer: string;
  explanation: string;
  hint: string;
  intensity: TwinIntensity;
  rationale: string;
}

export interface TwinPair {
  sourceQuestionId: string;
  candidates: TwinCandidate[];
  selectedCandidateId: string | null;
}

export interface ExamMetadata {
  title: string;
  subtitle: string;
  subject: string;
  grade: string;
  date: string;
  teacher: string;
  durationMinutes: number;
  columns: 1 | 2;
  showAnswerKey: boolean;
  showSolutions: boolean;
  showHints: boolean;
  targetMode: 'original' | 'twin';
}

export interface AISettings {
  apiKey: string;
  model: string;
  demoMode: boolean;
  rememberKey: boolean;
}

export interface ProjectSnapshot {
  version: '1.0';
  exportedAt: string;
  metadata: ExamMetadata;
  questions: ExamQuestion[];
  twins: Record<string, TwinPair>;
}

export const CIRCLED_NUMBERS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'] as const;

export const TWIN_INTENSITY_META: Record<
  TwinIntensity,
  { label: string; description: string }
> = {
  numeric: {
    label: '숫자 변형',
    description: '구조와 풀이 흐름은 유지하고 계수·상수만 깔끔하게 변형',
  },
  condition: {
    label: '조건 변형',
    description: '핵심 개념은 동일하되 주어진 조건이나 구하는 대상을 변형',
  },
  advanced: {
    label: '심화 변형',
    description: '추론 단계를 한 단계 확장해 고난도 내신·모의고사 대비',
  },
  basic: {
    label: '기초 변형',
    description: '핵심 원리 확인에 집중할 수 있도록 계산과 조건을 단순화',
  },
};

export const DIFFICULTY_LEVELS: DifficultyLevel[] = ['기초', '기본', '중상', '심화', '킬러'];

export const DEFAULT_EXAM_METADATA: ExamMetadata = {
  title: '2026학년도 대학수학능력시험 대비 모의평가',
  subtitle: '쌍둥이 변형 문제지',
  subject: '수학 영역',
  grade: '고3',
  date: '2026-12-09',
  teacher: '수학과',
  durationMinutes: 100,
  columns: 2,
  showAnswerKey: true,
  showSolutions: true,
  showHints: false,
  targetMode: 'twin',
};
