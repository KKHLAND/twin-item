# REA Reverse Engineering Analysis: PixyNote Exam & Twin-Item Workflow

> Target: `https://www.pixynote.com` (Public landing page & client-side exam OCR / editor bundles)
> Methodology: Static JavaScript bundle inspection & UX reconstruction inspired by [REA (Reverse Engineer Anything)](https://github.com/KKHLAND/rea)
> Output Project: `twin-item` (`c:\Github\twin-item`)

## 1. Evidence-Backed Architecture Summary

Inspection of the publicly served Next.js App Router bundles from `www.pixynote.com` reveals the following four-stage exam authoring and twin-item pipeline:

### Stage 1: PDF / Image Ingestion & Interactive Question Region Detection
- **Observed Client Modules**: `chunks/7159.e82d96837668ecd8.js`, `chunks/3535-bb43416bdcd0a602.js`
- **Mechanism**:
  - Supports **PDF** (multi-page) and **Image** (`PNG`, `JPG`, `WebP`) uploads via drag-and-drop or file picker, plus a built-in tutorial sample PDF (`2026_SAT_sample_v3.pdf`).
  - Uses high-DPI canvas rendering (`scale = min(3, 2400/width, sqrt(14e6/area))`) with white background fill.
  - Represents each detected question as a normalized bounding box `[x1, y1, x2, y2]` in `[0, 1]`.
  - Interactive pointer overlay supports:
    - Clicking a box to select a question
    - Moving boxes via pointer drag
    - 8-directional resizing (`nw`, `n`, `ne`, `e`, `se`, `s`, `sw`, `w`)
    - Drawing new regions (`영역 추가` crosshair mode) & deleting regions
  - Extracts each question image by cropping the rendered canvas with `0.8%` padding (`toDataURL("image/png", 1)`).
  - Supports both **single-question OCR** and **page/document batch OCR**.

### Stage 2: Structured Question & Math Formula Editor
- **Observed Client Modules**: `chunks/6921.b16c482f3cbd34cc.js`, `chunks/3535-bb43416bdcd0a602.js`
- **Data Model**:
  - `[문제]`: Question stem with inline/display math formulas, optional `< 보기 >` / `[ 보기 ]` / `| 보기 |` / `< 증명 >` callout boxes, and optional figure/diagram attachment.
  - Score extraction regex observed: `/[\(\[]\s*([\d][\d\.]*)점\s*[\)\]]/` (e.g. `[3점]`, `(4점)`).
  - Choice detection regex observed: `/[①②③④⑤⑥⑦⑧⑨⑩]/`.
  - `[정답]`, `[해설]`, `[힌트]` structured blocks per question.
  - Per-item AI commands: **AI 해설 요청**, **AI 힌트 요청**, **AI 유사문제 요청** (each allowing an optional custom teacher instruction).

### Stage 3: Twin Exam Generation (`쌍둥이 시험지 만들기`)
- **Observed Client Modules**: `chunks/app/page-b31802de13c3ece3.js`
- **Workflow**:
  - Transforms either a single question or an entire exam sheet into twin questions matching the original topic, structure, and difficulty.
  - Side-by-side comparison (`원본 시험지` vs `쌍둥이 시험지`) with candidate selection, difficulty tuning, and automatic answers & step-by-step explanations.

### Stage 4: Auto-Typeset Exam Paper & Multi-Format Export
- **Observed Client Modules**: `chunks/app/page-b31802de13c3ece3.js`, `chunks/3535-bb43416bdcd0a602.js`
- **Features**:
  - Automatic 2-column (수능/모의고사형) & 1-column exam sheet layout.
  - Toggleable Answer Key (`빠른 정답표`) & Detailed Solutions (`정답 및 해설`).
  - Export targets: **PDF (Print)**, **Word (`.docx`)**, **Hangul (`.hwpx`)**.

## 2. Visual Design Tokens Extracted
- Primary Brand Accent: `#be1e2e` (hover `#921825`, tint `#fbf2f3`)
- Secondary AI/Twin Accent: `#2f68c5` (hover `#2454a3`, tint `#f1f5fd`)
- Ink Strong / Muted: `#172033` / `#667085`
- Canvas / Surface / Border: `#fafbfc` / `#ffffff` / `#e3e9f1`
- Control / Card Radius: `10px` / `16px`

## 3. Clean-Room `twin-item` Implementation Architecture

We implement a clean, standalone **Next.js (App Router) + TypeScript + Tailwind CSS** application in `c:\Github\twin-item`:

- **Frontend Workspace (4-Step Seamless Studio)**:
  1. `Upload & Region OCR`: Real PDF (`pdfjs-dist`) & image renderer + interactive 8-handle bounding box editor + canvas cropper + sample Korean CSAT Math exam generator + single/batch AI OCR.
  2. `Question & Math Editor`: Split view (original cropped image + rich question/math editor with KaTeX real-time preview, quick LaTeX math toolbar, `<보기>` box editor, 5-choice/short-answer toggle, AI solution/hint generator).
  3. `Twin Question Studio`: Full-exam batch twin generation & per-item multi-candidate generation with side-by-side comparison (Original vs Twin), transformation intensity (숫자 변형 / 조건 변형 / 심화 / 기초), difficulty selector, custom prompt, and instant adoption.
  4. `Exam Typesetter & Export`: Authentic Korean CSAT 2-column & school exam 1-column live preview with Answer Key + Detailed Solutions + **PDF Print**, **Word (`.docx`)**, **Hangul (`.hwpx`)**, and **JSON backup** export.
- **Backend API Routes (`/api/*`)**:
  - `POST /api/detect-regions`: Gemini Vision bounding-box detection of questions on an exam page image.
  - `POST /api/ocr`: Gemini Vision OCR returning structured JSON (stem with LaTeX, box, choices, score, type, difficulty, topic, answer, explanation, hint).
  - `POST /api/twin`: Gemini structured twin-question generator (single or multiple candidates with verified answers & solutions).
  - `POST /api/ai-assist`: Gemini on-demand explanation, hint, or custom refinement generator.
  - Works seamlessly with `GEMINI_API_KEY` (server `.env.local` or in-app Settings modal) AND provides an instant built-in **Demo Mode** for zero-config testing.
