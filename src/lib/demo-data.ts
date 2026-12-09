import type {
  DifficultyLevel,
  ExamQuestion,
  NormalizedBBox,
  TwinCandidate,
  TwinIntensity,
} from '@/types/exam';

export const SAMPLE_REGION_BOXES: NormalizedBBox[] = [
  [0.055, 0.175, 0.485, 0.505],
  [0.055, 0.525, 0.485, 0.875],
  [0.515, 0.175, 0.945, 0.545],
  [0.515, 0.565, 0.945, 0.895],
];

export const SAMPLE_QUESTIONS: Omit<ExamQuestion, 'id' | 'pageIndex' | 'regionId' | 'sourceImageUrl'>[] = [
  {
    number: 1,
    stem: '다음 식의 값을 구하시오.\n$$\\left(\\sqrt[3]{2}\\right)^6 \\times 2^{-1} + \\log_2 8$$',
    boxKind: 'none',
    boxContent: '',
    type: 'multiple_choice',
    choices: ['3', '4', '5', '6', '7'],
    score: 2,
    difficulty: '기초',
    topic: '지수함수와 로그함수',
    answer: '③',
    explanation:
      '$\\left(\\sqrt[3]{2}\\right)^6 = \\left(2^{\\frac{1}{3}}\\right)^6 = 2^2 = 4$이고 $2^{-1} = \\frac{1}{2}$이므로 앞 항은 $4 \\times \\frac{1}{2} = 2$입니다.\n또한 $\\log_2 8 = \\log_2 2^3 = 3$이므로 구하는 값은 $2 + 3 = 5$입니다.',
    hint: '$\\sqrt[3]{2} = 2^{1/3}$로 바꾸어 지수법칙을 적용하고, $8 = 2^3$임을 이용해 로그 값을 구하세요.',
    ocrStatus: 'done',
  },
  {
    number: 2,
    stem: '함수 $f(x) = x^3 - 3x^2 + 2x + 5$에 대하여 곡선 $y = f(x)$ 위의 점 $(2, 5)$에서의 접선의 기울기를 구하시오.',
    boxKind: 'none',
    boxContent: '',
    type: 'multiple_choice',
    choices: ['1', '2', '3', '4', '5'],
    score: 3,
    difficulty: '기본',
    topic: '미분계수와 도함수',
    answer: '②',
    explanation:
      '함수 $f(x)$를 미분하면 $f\'(x) = 3x^2 - 6x + 2$입니다.\n점 $(2, 5)$에서의 접선의 기울기는 $f\'(2)$이므로\n$$f\'(2) = 3(2)^2 - 6(2) + 2 = 12 - 12 + 2 = 2$$입니다.',
    hint: '곡선 위의 점 $(a, f(a))$에서의 접선의 기울기는 미분계수 $f\'(a)$와 같습니다.',
    ocrStatus: 'done',
  },
  {
    number: 3,
    stem: '최고차항의 계수가 $1$인 삼차함수 $f(x)$가 $f(0)=0$, $f\'(1)=0$, $f\'(-1)=0$을 만족시킬 때, <보기>에서 옳은 것만을 있는 대로 고른 것은?',
    boxKind: '보기',
    boxContent:
      'ㄱ. $f(x) = x^3 - 3x$이다.\nㄴ. 함수 $f(x)$는 $x = 1$에서 극솟값 $-2$를 갖는다.\nㄷ. 방정식 $f(x) = 2$의 서로 다른 실근의 개수는 $2$이다.',
    type: 'multiple_choice',
    choices: ['ㄱ', 'ㄱ, ㄴ', 'ㄱ, ㄷ', 'ㄴ, ㄷ', 'ㄱ, ㄴ, ㄷ'],
    score: 4,
    difficulty: '중상',
    topic: '도함수의 활용 (극대와 극소)',
    answer: '⑤',
    explanation:
      '삼차함수의 최고차항 계수가 $1$이므로 $f\'(x) = 3(x-1)(x+1) = 3x^2 - 3$입니다.\n적분하면 $f(x) = x^3 - 3x + C$이고 $f(0) = 0$에서 $C = 0$이므로 $f(x) = x^3 - 3x$ (ㄱ 참).\n극솟값은 $f(1) = 1 - 3 = -2$ (ㄴ 참).\n극댓값은 $f(-1) = -1 + 3 = 2$이므로 $y = f(x)$와 직선 $y = 2$는 $x = -1$에서 접하고 $x = 2$에서 교차하여 서로 다른 실근은 $2$개입니다 (ㄷ 참).',
    hint: '$f\'(x) = 3(x-1)(x+1)$을 전개해 부정적분한 뒤, 극댓값과 극솟값을 비교해 그래프의 개형을 그려 보세요.',
    ocrStatus: 'done',
  },
  {
    number: 4,
    stem: '공차가 $3$인 등차수열 $\\{a_n\\}$에 대하여 $a_2 + a_5 = 27$일 때, $a_8$의 값을 구하시오.',
    boxKind: 'none',
    boxContent: '',
    type: 'short_answer',
    choices: [],
    score: 3,
    difficulty: '기본',
    topic: '등차수열과 등비수열',
    answer: '27',
    explanation:
      '첫째항을 $a_1$, 공차를 $d = 3$이라 하면\n$$a_2 + a_5 = (a_1 + 3) + (a_1 + 12) = 2a_1 + 15 = 27$$\n따라서 $2a_1 = 12$, $a_1 = 6$입니다.\n구하는 제8항은 $a_8 = a_1 + 7d = 6 + 7 \\times 3 = 27$입니다.',
    hint: '등차수열의 일반항 $a_n = a_1 + (n-1)d$에 $d=3$을 대입해 첫째항 $a_1$을 먼저 찾으세요.',
    ocrStatus: 'done',
  },
];

const DEMO_TWIN_BANK: Record<number, Record<TwinIntensity, Omit<TwinCandidate, 'id'>>> = {
  1: {
    numeric: {
      stem: '다음 식의 값을 구하시오.\n$$\\left(\\sqrt[3]{3}\\right)^6 \\times 3^{-1} + \\log_3 27$$',
      boxKind: 'none',
      boxContent: '',
      type: 'multiple_choice',
      choices: ['4', '5', '6', '7', '8'],
      score: 2,
      difficulty: '기초',
      topic: '지수함수와 로그함수',
      answer: '③',
      explanation:
        '$\\left(\\sqrt[3]{3}\\right)^6 = 3^2 = 9$이고 $9 \\times 3^{-1} = 3$입니다.\n또한 $\\log_3 27 = \\log_3 3^3 = 3$이므로 구하는 값은 $3 + 3 = 6$입니다.',
      hint: '밑을 $3$으로 통일하여 지수법칙과 로그의 성질을 적용하세요.',
      intensity: 'numeric',
      rationale: '밑을 2에서 3으로, 진수를 8에서 27로 치환하여 동일한 지수·로그 계산 능력을 평가합니다.',
    },
    condition: {
      stem: '실수 $a = \\left(\\sqrt{4}\\right)^3 \\times 2^{-2}$일 때, $a + \\log_2 (4a)$의 값을 구하시오.',
      boxKind: 'none',
      boxContent: '',
      type: 'multiple_choice',
      choices: ['3', '4', '5', '6', '7'],
      score: 3,
      difficulty: '기본',
      topic: '지수함수와 로그함수',
      answer: '③',
      explanation:
        '$a = 2^3 \\times 2^{-2} = 2$입니다.\n따라서 $a + \\log_2(4a) = 2 + \\log_2 8 = 2 + 3 = 5$입니다.',
      hint: '먼저 $a$의 값을 지수법칙으로 간단히 정리한 뒤 로그식에 대입하세요.',
      intensity: 'condition',
      rationale: '직접 계산형에서 중간 변수 $a$를 도입해 연쇄 대입 조건으로 변형했습니다.',
    },
    advanced: {
      stem: '양수 $k$에 대하여 $\\left(\\sqrt[3]{2}\\right)^6 \\times 2^{-1} + \\log_2 k = 7$을 만족시킬 때, $k$의 값을 구하시오.',
      boxKind: 'none',
      boxContent: '',
      type: 'multiple_choice',
      choices: ['8', '16', '24', '32', '64'],
      score: 3,
      difficulty: '중상',
      topic: '지수함수와 로그함수',
      answer: '④',
      explanation:
        '$\\left(\\sqrt[3]{2}\\right)^6 \\times 2^{-1} = 4 \\times \\frac{1}{2} = 2$이므로 $\\log_2 k = 5$입니다.\n따라서 $k = 2^5 = 32$입니다.',
      hint: '지수 항을 먼저 계산해 $\\log_2 k$의 값을 구한 후 지수 형태로 바꾸세요.',
      intensity: 'advanced',
      rationale: '단순 값 계산에서 미지수 $k$를 역추적하는 로그방정식 형태로 심화했습니다.',
    },
    basic: {
      stem: '다음 식의 값을 구하시오.\n$$2^3 \\times 2^{-1} + \\log_2 4$$',
      boxKind: 'none',
      boxContent: '',
      type: 'multiple_choice',
      choices: ['4', '5', '6', '7', '8'],
      score: 2,
      difficulty: '기초',
      topic: '지수함수와 로그함수',
      answer: '③',
      explanation: '$2^3 \\times 2^{-1} = 2^2 = 4$이고 $\\log_2 4 = 2$이므로 합은 $6$입니다.',
      hint: '지수법칙 $2^a \\times 2^b = 2^{a+b}$를 사용하세요.',
      intensity: 'basic',
      rationale: '거듭제곱근을 정수 지수로 단순화하여 기초 개념 확인용으로 변형했습니다.',
    },
  },
  2: {
    numeric: {
      stem: '함수 $f(x) = x^3 - 4x^2 + 5x + 1$에 대하여 곡선 $y = f(x)$ 위의 점 $(2, 3)$에서의 접선의 기울기를 구하시오.',
      boxKind: 'none',
      boxContent: '',
      type: 'multiple_choice',
      choices: ['1', '2', '3', '4', '5'],
      score: 3,
      difficulty: '기본',
      topic: '미분계수와 도함수',
      answer: '①',
      explanation:
        '$f\'(x) = 3x^2 - 8x + 5$이므로\n$$f\'(2) = 3(4) - 8(2) + 5 = 12 - 16 + 5 = 1$$입니다.',
      hint: '도함수 $f\'(x)$를 구하고 $x=2$를 대입하세요.',
      intensity: 'numeric',
      rationale: '삼차함수의 계수를 변경하여 동일한 접선의 기울기 풀이 절차를 연습하도록 구성했습니다.',
    },
    condition: {
      stem: '함수 $f(x) = x^3 - 3x^2 + ax + 5$에 대하여 곡선 $y = f(x)$ 위의 점 $(2, f(2))$에서의 접선의 기울기가 $6$일 때, 상수 $a$의 값을 구하시오.',
      boxKind: 'none',
      boxContent: '',
      type: 'multiple_choice',
      choices: ['2', '4', '6', '8', '10'],
      score: 3,
      difficulty: '중상',
      topic: '미분계수와 도함수',
      answer: '③',
      explanation:
        '$f\'(x) = 3x^2 - 6x + a$이므로 $f\'(2) = 12 - 12 + a = a$입니다.\n접선의 기울기가 $6$이므로 $a = 6$입니다.',
      hint: '미정계수 $a$가 포함된 상태로 도함수 $f\'(x)$를 구한 뒤 $f\'(2)=6$을 푸세요.',
      intensity: 'condition',
      rationale: '기울기를 구하는 문제에서 기울기 조건을 주고 미정계수 $a$를 구하도록 역변형했습니다.',
    },
    advanced: {
      stem: '곡선 $y = x^3 - 3x^2 + 2x + 5$ 위의 점 $(2, 5)$에서의 접선이 $y$축과 만나는 점의 $y$좌표를 구하시오.',
      boxKind: 'none',
      boxContent: '',
      type: 'multiple_choice',
      choices: ['1', '2', '3', '4', '5'],
      score: 4,
      difficulty: '심화',
      topic: '접선의 방정식',
      answer: '①',
      explanation:
        '$f\'(x) = 3x^2 - 6x + 2$에서 기울기는 $f\'(2) = 2$입니다.\n접선의 방정식은 $y - 5 = 2(x - 2)$, 즉 $y = 2x + 1$이므로 $y$절편은 $1$입니다.',
      hint: '접선의 기울기를 먼저 구하고, 점 $(2, 5)$를 지나는 직선의 방정식을 세우세요.',
      intensity: 'advanced',
      rationale: '접선의 기울기에서 접선의 방정식과 $y$절편을 구하는 단계까지 확장했습니다.',
    },
    basic: {
      stem: '함수 $f(x) = x^2 - 3x + 4$에 대하여 곡선 $y = f(x)$ 위의 점 $(3, 4)$에서의 접선의 기울기를 구하시오.',
      boxKind: 'none',
      boxContent: '',
      type: 'multiple_choice',
      choices: ['1', '2', '3', '4', '5'],
      score: 2,
      difficulty: '기초',
      topic: '미분계수와 도함수',
      answer: '③',
      explanation: '$f\'(x) = 2x - 3$이므로 $f\'(3) = 6 - 3 = 3$입니다.',
      hint: '이차함수를 미분해 $x=3$에서의 미분계수를 구하세요.',
      intensity: 'basic',
      rationale: '차수를 3차에서 2차로 낮추어 기초 미분계수 계산을 연습하도록 구성했습니다.',
    },
  },
  3: {
    numeric: {
      stem: '최고차항의 계수가 $1$인 삼차함수 $f(x)$가 $f(0)=0$, $f\'(2)=0$, $f\'(-2)=0$을 만족시킬 때, <보기>에서 옳은 것만을 있는 대로 고른 것은?',
      boxKind: '보기',
      boxContent:
        'ㄱ. $f(x) = x^3 - 12x$이다.\nㄴ. 함수 $f(x)$는 $x = 2$에서 극솟값 $-16$을 갖는다.\nㄷ. 방정식 $f(x) = 16$의 서로 다른 실근의 개수는 $2$이다.',
      type: 'multiple_choice',
      choices: ['ㄱ', 'ㄱ, ㄴ', 'ㄱ, ㄷ', 'ㄴ, ㄷ', 'ㄱ, ㄴ, ㄷ'],
      score: 4,
      difficulty: '중상',
      topic: '도함수의 활용 (극대와 극소)',
      answer: '⑤',
      explanation:
        '$f\'(x) = 3(x-2)(x+2) = 3x^2 - 12$이므로 $f(0)=0$에서 $f(x) = x^3 - 12x$ (ㄱ 참).\n극솟값 $f(2) = 8 - 24 = -16$ (ㄴ 참).\n극댓값 $f(-2) = -8 + 24 = 16$이므로 $f(x)=16$은 중근 $x=-2$와 실근 $x=4$를 가져 서로 다른 실근이 $2$개입니다 (ㄷ 참).',
      hint: '$f\'(x)=3(x^2-4)$에서 원함수 $f(x)$를 복원한 뒤 극값을 구하세요.',
      intensity: 'numeric',
      rationale: '극값의 위치를 $\\pm 1$에서 $\\pm 2$로 평행 확장하여 동일한 기함수 삼차함수 성질을 평가합니다.',
    },
    condition: {
      stem: '최고차항의 계수가 $1$인 삼차함수 $f(x)$가 $f(0)=1$, $f\'(1)=0$, $f\'(-1)=0$을 만족시킬 때, <보기>에서 옳은 것만을 있는 대로 고른 것은?',
      boxKind: '보기',
      boxContent:
        'ㄱ. $f\'(x) = 3x^2 - 3$이다.\nㄴ. 함수 $f(x)$의 극댓값과 극솟값의 합은 $2$이다.\nㄷ. 방정식 $f(x) = 0$은 서로 다른 세 실근을 갖는다.',
      type: 'multiple_choice',
      choices: ['ㄱ', 'ㄱ, ㄴ', 'ㄱ, ㄷ', 'ㄴ, ㄷ', 'ㄱ, ㄴ, ㄷ'],
      score: 4,
      difficulty: '심화',
      topic: '도함수의 활용 (극대와 극소)',
      answer: '⑤',
      explanation:
        '$f(x) = x^3 - 3x + 1$입니다 (ㄱ 참).\n극댓값 $f(-1)=3$, 극솟값 $f(1)=-1$이므로 합은 $2$입니다 (ㄴ 참).\n극댓값과 극솟값의 곱이 $3 \\times (-1) < 0$이므로 $x$축과 서로 다른 세 점에서 만납니다 (ㄷ 참).',
      hint: '상수항 $f(0)=1$이 그래프를 $y$축 방향으로 $+1$ 평행이동시킴에 주목하세요.',
      intensity: 'condition',
      rationale: '원점 대칭 조건을 $f(0)=1$로 이동시켜 극값의 부호 판별(실근 3개 조건)을 추가했습니다.',
    },
    advanced: {
      stem: '최고차항의 계수가 $1$인 삼차함수 $f(x)$가 $f(0)=0$, $f\'(1)=0$, $f\'(-1)=0$을 만족시킬 때, 함수 $g(x) = |f(x) - k|$가 오직 한 점에서만 미분가능하지 않도록 하는 정수 $k$의 최솟값은?',
      boxKind: 'none',
      boxContent: '',
      type: 'multiple_choice',
      choices: ['1', '2', '3', '4', '5'],
      score: 4,
      difficulty: '킬러',
      topic: '도함수의 활용 (절댓값 함수의 미분가능성)',
      answer: '②',
      explanation:
        '$f(x) = x^3 - 3x$의 극댓값은 $2$, 극솟값은 $-2$입니다.\n$|f(x)-k|$가 한 점에서만 미분불가능하려면 $k \\ge 2$ 또는 $k \\le -2$여야 하므로, 양의 정수 $k$ 중 최솟값은 $2$입니다(전체 정수 기준 조건 시 극댓값 경계 $k=2$).',
      hint: '직선 $y=k$가 $y=f(x)$와 접하거나 극값 바깥에 있을 때 교점의 개수를 확인하세요.',
      intensity: 'advanced',
      rationale: '합답형 극값 추론을 절댓값 함수의 미분가능성 킬러 유형으로 확장했습니다.',
    },
    basic: {
      stem: '함수 $f(x) = x^3 - 3x$의 극댓값과 극솟값의 차를 구하시오.',
      boxKind: 'none',
      boxContent: '',
      type: 'multiple_choice',
      choices: ['2', '3', '4', '5', '6'],
      score: 3,
      difficulty: '기본',
      topic: '도함수의 활용 (극대와 극소)',
      answer: '③',
      explanation:
        '$f\'(x) = 3x^2 - 3 = 0$에서 $x = \\pm 1$입니다.\n극댓값 $f(-1)=2$, 극솟값 $f(1)=-2$이므로 차는 $2 - (-2) = 4$입니다.',
      hint: '$f\'(x)=0$이 되는 $x$값을 찾아 함숫값을 대입하세요.',
      intensity: 'basic',
      rationale: '원본 합답형에서 함수 식을 직접 제시해 극값 계산에만 집중하도록 단순화했습니다.',
    },
  },
  4: {
    numeric: {
      stem: '공차가 $4$인 등차수열 $\\{a_n\\}$에 대하여 $a_2 + a_6 = 34$일 때, $a_9$의 값을 구하시오.',
      boxKind: 'none',
      boxContent: '',
      type: 'short_answer',
      choices: [],
      score: 3,
      difficulty: '기본',
      topic: '등차수열과 등비수열',
      answer: '37',
      explanation:
        '$a_2 + a_6 = (a_1 + 4) + (a_1 + 20) = 2a_1 + 24 = 34$에서 $a_1 = 5$입니다.\n따라서 $a_9 = 5 + 8 \\times 4 = 37$입니다.',
      hint: '등차중항 $a_2 + a_6 = 2a_4$를 이용하면 $a_4 = 17$을 바로 구할 수 있습니다.',
      intensity: 'numeric',
      rationale: '공차와 항 번호를 조정하여 동일한 등차수열 일반항 구조를 유지했습니다.',
    },
    condition: {
      stem: '등차수열 $\\{a_n\\}$에 대하여 $a_2 + a_5 = 27$이고 $a_8 = 27$일 때, 첫째항 $a_1$의 값을 구하시오.',
      boxKind: 'none',
      boxContent: '',
      type: 'short_answer',
      choices: [],
      score: 3,
      difficulty: '중상',
      topic: '등차수열과 등비수열',
      answer: '6',
      explanation:
        '$2a_1 + 5d = 27$이고 $a_1 + 7d = 27$입니다.\n두 식을 연립하면 $a_1 = 2d$이므로 $9d = 27 \\Rightarrow d = 3$, 따라서 $a_1 = 6$입니다.',
      hint: '두 조건을 $a_1$과 공차 $d$에 대한 연립일차방정식으로 세우세요.',
      intensity: 'condition',
      rationale: '공차를 직접 주는 대신 $a_8$을 조건으로 바꾸어 연립방정식 풀이를 요구합니다.',
    },
    advanced: {
      stem: '공차가 $3$인 등차수열 $\\{a_n\\}$에 대하여 $a_2 + a_5 = 27$일 때, 첫째항부터 제$10$항까지의 합 $S_{10}$의 값을 구하시오.',
      boxKind: 'none',
      boxContent: '',
      type: 'short_answer',
      choices: [],
      score: 4,
      difficulty: '심화',
      topic: '등차수열의 합',
      answer: '195',
      explanation:
        '$2a_1 + 15 = 27$에서 $a_1 = 6$이고 $a_{10} = 6 + 9 \\times 3 = 33$입니다.\n따라서 $S_{10} = \\frac{10(6 + 33)}{2} = 195$입니다.',
      hint: '$a_1$을 구한 뒤 등차수열의 합 공식 $S_n = \\frac{n(a_1 + a_n)}{2}$을 적용하세요.',
      intensity: 'advanced',
      rationale: '특정 항 계산에서 등차수열의 합 $S_{10}$을 구하는 단계로 심화했습니다.',
    },
    basic: {
      stem: '첫째항이 $6$이고 공차가 $3$인 등차수열 $\\{a_n\\}$에서 $a_7$의 값을 구하시오.',
      boxKind: 'none',
      boxContent: '',
      type: 'short_answer',
      choices: [],
      score: 2,
      difficulty: '기초',
      topic: '등차수열과 등비수열',
      answer: '24',
      explanation: '$a_7 = 6 + 6 \\times 3 = 24$입니다.',
      hint: '$a_n = a_1 + (n-1)d$에 $n=7$을 대입하세요.',
      intensity: 'basic',
      rationale: '첫째항을 직접 제공하여 일반항 공식 적용 연습에 집중하도록 단순화했습니다.',
    },
  },
};

export function demoOcrQuestion(questionNumber: number): Omit<ExamQuestion, 'id' | 'pageIndex' | 'regionId' | 'sourceImageUrl'> {
  const sample = SAMPLE_QUESTIONS[(questionNumber - 1) % SAMPLE_QUESTIONS.length];
  return {
    ...sample,
    number: questionNumber,
    choices: [...sample.choices],
  };
}

export function demoGenerateTwins(
  question: ExamQuestion,
  intensity: TwinIntensity,
  targetDifficulty: DifficultyLevel | 'auto',
  count: number,
  customPrompt?: string
): TwinCandidate[] {
  const safeCount = Math.max(1, Math.min(3, count));
  const intensityOrder: TwinIntensity[] = [
    intensity,
    ...(['numeric', 'condition', 'advanced', 'basic'] as TwinIntensity[]).filter(
      (item) => item !== intensity
    ),
  ];

  const matchedIndex = SAMPLE_QUESTIONS.findIndex(
    (q) =>
      q.topic === question.topic ||
      q.stem.slice(0, 18) === question.stem.slice(0, 18)
  );

  const bankEntry = matchedIndex >= 0 ? DEMO_TWIN_BANK[matchedIndex + 1] : undefined;

  return Array.from({ length: safeCount }, (_, idx) => {
    const mode = intensityOrder[idx % intensityOrder.length];
    const id = `twin-${question.id}-${mode}-${Date.now()}-${idx}`;

    if (bankEntry && bankEntry[mode]) {
      const base = bankEntry[mode];
      return {
        ...base,
        id,
        choices: [...base.choices],
        difficulty: targetDifficulty === 'auto' ? base.difficulty : targetDifficulty,
        rationale: customPrompt
          ? `${base.rationale} (교사 요청 반영: "${customPrompt}")`
          : base.rationale,
      };
    }

    const shift = idx + 1;
    const perturbedStem = question.stem.replace(/\d+/g, (m) => {
      const n = Number.parseInt(m, 10);
      if (n <= 1 || n >= 100) return m;
      return String(n + shift);
    });

    return {
      id,
      stem:
        perturbedStem !== question.stem
          ? perturbedStem
          : `${question.stem}\n(쌍둥이 변형 #${shift})`,
      boxKind: question.boxKind,
      boxContent: question.boxContent,
      type: question.type,
      choices: [...question.choices],
      score: question.score,
      difficulty: targetDifficulty === 'auto' ? question.difficulty : targetDifficulty,
      topic: question.topic || '수학 일반',
      answer: question.answer || '①',
      explanation:
        question.explanation ||
        '데모 모드에서 생성된 변형 문항입니다. AI 설정에서 Gemini API 키를 연결하면 새로운 수치에 맞춰 완전히 재계산된 정답과 단계별 해설이 생성됩니다.',
      hint: question.hint || '원본 문항의 핵심 공식을 그대로 적용해 단계별로 정리해 보세요.',
      intensity: mode,
      rationale: customPrompt
        ? `데모 모드(${mode}) 변형 — 교사 요청: "${customPrompt}"`
        : `데모 모드(${mode}) 자동 변형 후보 #${shift}`,
    };
  });
}

export function demoAiAssist(
  question: ExamQuestion,
  action: 'explanation' | 'hint' | 'refine',
  instruction?: string
): { explanation?: string; hint?: string; stem?: string; note: string } {
  const suffix = instruction ? `\n\n[요청 반영: ${instruction}]` : '';
  if (action === 'explanation') {
    return {
      explanation:
        (question.explanation ||
          `1. 주어진 조건을 정리합니다.\n2. "${question.topic || '핵심 개념'}"의 성질을 적용하여 식을 세웁니다.\n3. 최종 계산 결과 정답은 ${question.answer || '(정답 확인 필요)'}입니다.`) +
        suffix,
      note: '데모 모드 AI 해설 생성 완료',
    };
  }
  if (action === 'hint') {
    return {
      hint:
        (question.hint ||
          '문항에서 주어진 조건을 식으로 먼저 옮긴 뒤, 구하고자 하는 값과 연결되는 핵심 공식을 떠올려 보세요.') +
        suffix,
      note: '데모 모드 AI 힌트 생성 완료',
    };
  }
  return {
    stem: question.stem.trim() + (instruction ? `\n(${instruction})` : ''),
    note: '데모 모드 문항 표현 다듬기 완료',
  };
}
