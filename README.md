# twin-item

> **시험지 하나로, 쌍둥이 문제부터 해설까지**
> AI Exam OCR · KaTeX Math Editor · Twin Question Generator · Multi-Format Exporter (PDF / DOCX / HWPX)

## 주요 기능 (4-Step Seamless Studio)

1. **시험지 업로드 & 영역 OCR (`Step 1`)**
   - 다중 페이지 PDF (`pdfjs-dist`) 및 이미지 (`PNG`, `JPG`, `WebP`) 고해상도 캔버스 렌더링
   - 8방향 리사이즈 핸들 및 드래그 이동·신규 영역 그리기를 지원하는 인터랙티브 문항 박스 에디터
   - AI 문항 자동 감지 (`POST /api/detect-regions`) 및 단건·일괄 OCR (`POST /api/ocr`)
   - API 키 없이 바로 체험 가능한 **2026 수능 수학 샘플 시험지** 내장

2. **문항·수식 에디터 (`Step 2`)**
   - 원본 크롭 이미지와 **실시간 KaTeX 수식 미리보기** 분할 화면
   - 퀵 LaTeX 수식 툴바, `<보기>`/`<증명>`/`<조건>` 박스 편집, 객관식 5지선다·단답형·서술형 전환
   - 문항별 AI 조교 (`POST /api/ai-assist`): **AI 해설 요청**, **AI 힌트 요청**, **AI 문항 다듬기**

3. **쌍둥이 출제 스튜디오 (`Step 3`)**
   - 전체 시험지 일괄 변형 및 문항별 1~3개 후보 생성·비교 (`POST /api/twin`)
   - 변형 강도(`숫자 변형` / `조건 변형` / `심화` / `기초`), 목표 난이도, 교사 맞춤 지시 지원
   - 원본 vs 쌍둥이 좌우 비교 및 검증된 정답·단계별 해설 확인

4. **시험지 조판 & 다중 포맷 내보내기 (`Step 4`)**
   - 수능/모의고사형 2단 및 내신/학습지형 1단 실시간 A4 미리보기
   - 빠른 정답표(`빠른 정답표`) 및 상세 해설(`정답 및 상세 해설`) 포함 옵션
   - **PDF 인쇄(A4)**, **Word (`.docx`)**, **한글 (`.hwpx`)**, **프로젝트 JSON 백업/복원** 지원

## 시작하기

```bash
npm install
cp .env.local.example .env.local
# .env.local에 GEMINI_API_KEY를 입력하거나, 앱 우측 상단 [AI 설정]에서 데모 모드로 바로 시작할 수 있습니다.
npm run dev
```

브라우저에서 `http://localhost:3000`을 열어 사용합니다.

## 기술 스택

- **Framework**: Next.js 15 (App Router), React 19, TypeScript 5
- **Styling**: Tailwind CSS v4
- **AI**: Google Gemini API (`@google/genai`) + Zero-Config Demo Mode
- **Math & PDF**: KaTeX, `pdfjs-dist`
- **Export**: `docx` (`.docx`), `jszip` (OWPML `.hwpx`), Print CSS (A4 PDF)
