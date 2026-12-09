'use client';

import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { generateHwpxBuffer } from '@/lib/hwpx-builder';
import {
  CIRCLED_NUMBERS,
  type ExamMetadata,
  type ExamQuestion,
  type ProjectSnapshot,
  type TwinPair,
} from '@/types/exam';
import { latexToPlainMath } from '@/lib/math-render';

export interface PrintableQuestion {
  number: number;
  stem: string;
  boxKind: ExamQuestion['boxKind'];
  boxContent: string;
  type: ExamQuestion['type'];
  choices: string[];
  score: number;
  difficulty: ExamQuestion['difficulty'];
  topic: string;
  answer: string;
  explanation: string;
  hint: string;
  isTwin: boolean;
}

export function resolveExamQuestions(
  questions: ExamQuestion[],
  twins: Record<string, TwinPair>,
  mode: 'original' | 'twin'
): PrintableQuestion[] {
  return questions.map((q) => {
    if (mode === 'twin') {
      const pair = twins[q.id];
      const chosen =
        pair?.candidates.find((c) => c.id === pair.selectedCandidateId) ??
        pair?.candidates[0];
      if (chosen) {
        return {
          number: q.number,
          stem: chosen.stem,
          boxKind: chosen.boxKind,
          boxContent: chosen.boxContent,
          type: chosen.type,
          choices: chosen.choices,
          score: chosen.score,
          difficulty: chosen.difficulty,
          topic: chosen.topic,
          answer: chosen.answer,
          explanation: chosen.explanation,
          hint: chosen.hint,
          isTwin: true,
        };
      }
    }
    return {
      number: q.number,
      stem: q.stem,
      boxKind: q.boxKind,
      boxContent: q.boxContent,
      type: q.type,
      choices: q.choices,
      score: q.score,
      difficulty: q.difficulty,
      topic: q.topic,
      answer: q.answer,
      explanation: q.explanation,
      hint: q.hint,
      isTwin: false,
    };
  });
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFileBase(title: string): string {
  return (title || 'twin-item-exam')
    .replace(/[\\/:*?"<>|]/g, '')
    .trim()
    .slice(0, 60) || 'twin-item-exam';
}

/**
 * Exports the exam sheet (plus optional Answer Key & Detailed Solutions) as Microsoft Word (.docx).
 */
export async function exportExamToDocx(
  metadata: ExamMetadata,
  items: PrintableQuestion[]
): Promise<void> {
  const children: Array<Paragraph | Table> = [];

  // Header block
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: metadata.title,
          bold: true,
          size: 28,
          font: 'Malgun Gothic',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: `${metadata.subject}  |  ${metadata.subtitle}`,
          bold: true,
          size: 22,
          color: '1D4ED8',
          font: 'Malgun Gothic',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 220 },
      border: {
        bottom: { style: BorderStyle.DOUBLE, size: 6, color: '172033' },
      },
      children: [
        new TextRun({
          text: `${metadata.grade}  ·  ${metadata.date}  ·  출제: ${metadata.teacher}  ·  제한시간 ${metadata.durationMinutes}분  ·  총 ${items.length}문항`,
          size: 18,
          color: '667085',
          font: 'Malgun Gothic',
        }),
      ],
    })
  );

  // Questions
  for (const item of items) {
    const stemLines = latexToPlainMath(item.stem).split('\n');
    stemLines.forEach((line, lineIdx) => {
      children.push(
        new Paragraph({
          spacing: { before: lineIdx === 0 ? 180 : 40, after: 40 },
          children: [
            ...(lineIdx === 0
              ? [
                  new TextRun({
                    text: `${item.number}. `,
                    bold: true,
                    size: 21,
                    font: 'Malgun Gothic',
                  }),
                ]
              : []),
            new TextRun({
              text: line,
              size: 20,
              font: 'Malgun Gothic',
            }),
            ...(lineIdx === stemLines.length - 1
              ? [
                  new TextRun({
                    text: `  [${item.score}점]`,
                    bold: true,
                    size: 18,
                    color: '475467',
                    font: 'Malgun Gothic',
                  }),
                ]
              : []),
          ],
        })
      );
    });

    // Optional <보기> box
    if (item.boxKind !== 'none' && item.boxContent.trim()) {
      const boxLines = latexToPlainMath(item.boxContent).split('\n');
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  margins: { top: 100, bottom: 100, left: 160, right: 160 },
                  borders: {
                    top: { style: BorderStyle.SINGLE, size: 4, color: '667085' },
                    bottom: { style: BorderStyle.SINGLE, size: 4, color: '667085' },
                    left: { style: BorderStyle.SINGLE, size: 4, color: '667085' },
                    right: { style: BorderStyle.SINGLE, size: 4, color: '667085' },
                  },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { after: 60 },
                      children: [
                        new TextRun({
                          text: `< ${item.boxKind} >`,
                          bold: true,
                          size: 19,
                          font: 'Malgun Gothic',
                        }),
                      ],
                    }),
                    ...boxLines.map(
                      (bl) =>
                        new Paragraph({
                          spacing: { after: 40 },
                          children: [
                            new TextRun({
                              text: bl,
                              size: 19,
                              font: 'Malgun Gothic',
                            }),
                          ],
                        })
                    ),
                  ],
                }),
              ],
            }),
          ],
        })
      );
    }

    // Choices
    if (item.type === 'multiple_choice' && item.choices.length > 0) {
      const choiceText = item.choices
        .map((choice, idx) => `${CIRCLED_NUMBERS[idx] ?? `(${idx + 1})`} ${latexToPlainMath(choice)}`)
        .join('     ');
      children.push(
        new Paragraph({
          spacing: { before: 80, after: 140 },
          indent: { left: 220 },
          children: [
            new TextRun({
              text: choiceText,
              size: 19,
              font: 'Malgun Gothic',
            }),
          ],
        })
      );
    } else {
      children.push(
        new Paragraph({
          spacing: { before: 80, after: 160 },
          indent: { left: 220 },
          children: [
            new TextRun({
              text:
                item.type === 'short_answer'
                  ? '[단답형]  답 : ________________________'
                  : '[서술형]  풀이 과정과 답을 서술하시오.',
              size: 18,
              color: '667085',
              font: 'Malgun Gothic',
            }),
          ],
        })
      );
    }
  }

  // Answer Key Section
  const solutionChildren: Array<Paragraph | Table> = [];
  if (metadata.showAnswerKey) {
    solutionChildren.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 120 },
        children: [
          new TextRun({
            text: '빠른 정답표',
            bold: true,
            size: 24,
            font: 'Malgun Gothic',
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new TextRun({ text: '번호', bold: true, size: 18 })],
                  }),
                ],
              }),
              new TableCell({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new TextRun({ text: '정답', bold: true, size: 18 })],
                  }),
                ],
              }),
              new TableCell({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new TextRun({ text: '배점', bold: true, size: 18 })],
                  }),
                ],
              }),
              new TableCell({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new TextRun({ text: '단원 / 난이도', bold: true, size: 18 })],
                  }),
                ],
              }),
            ],
          }),
          ...items.map(
            (item) =>
              new TableRow({
                children: [
                  new TableCell({
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [new TextRun({ text: `${item.number}번`, size: 18 })],
                      }),
                    ],
                  }),
                  new TableCell({
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [
                          new TextRun({
                            text: latexToPlainMath(item.answer) || '-',
                            bold: true,
                            size: 18,
                            color: '1D4ED8',
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [new TextRun({ text: `${item.score}점`, size: 18 })],
                      }),
                    ],
                  }),
                  new TableCell({
                    children: [
                      new Paragraph({
                        children: [
                          new TextRun({
                            text: `${item.topic} (${item.difficulty})`,
                            size: 18,
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              })
          ),
        ],
      })
    );
  }

  // Detailed Solutions
  if (metadata.showSolutions) {
    solutionChildren.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 320, after: 120 },
        children: [
          new TextRun({
            text: '정답 및 상세 해설',
            bold: true,
            size: 24,
            font: 'Malgun Gothic',
          }),
        ],
      })
    );

    for (const item of items) {
      solutionChildren.push(
        new Paragraph({
          spacing: { before: 140, after: 40 },
          children: [
            new TextRun({
              text: `${item.number}번  [정답] ${latexToPlainMath(item.answer) || '-'}  (${item.score}점 · ${item.topic})`,
              bold: true,
              size: 20,
              color: '0284C7',
              font: 'Malgun Gothic',
            }),
          ],
        })
      );

      for (const line of latexToPlainMath(item.explanation || '해설이 입력되지 않았습니다.').split('\n')) {
        solutionChildren.push(
          new Paragraph({
            spacing: { after: 40 },
            indent: { left: 180 },
            children: [
              new TextRun({
                text: line,
                size: 19,
                font: 'Malgun Gothic',
              }),
            ],
          })
        );
      }

      if (metadata.showHints && item.hint.trim()) {
        solutionChildren.push(
          new Paragraph({
            spacing: { after: 80 },
            indent: { left: 180 },
            children: [
              new TextRun({
                text: `[힌트] ${latexToPlainMath(item.hint)}`,
                italics: true,
                size: 18,
                color: '667085',
                font: 'Malgun Gothic',
              }),
            ],
          })
        );
      }
    }
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 900, bottom: 900, left: 900, right: 900 },
          },
          column:
            metadata.columns === 2
              ? { count: 2, space: 480, separate: true }
              : { count: 1, space: 0, separate: false },
        },
        children,
      },
      ...(solutionChildren.length > 0
        ? [
            {
              properties: {
                page: {
                  margin: { top: 900, bottom: 900, left: 900, right: 900 },
                },
              },
              children: solutionChildren,
            },
          ]
        : []),
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `${sanitizeFileBase(metadata.title)}.docx`);
}

/**
 * Exports a Hancom Office Hangul (OWPML 1.5 / KS X 6101) compliant .hwpx file.
 */
export async function exportExamToHwpx(
  metadata: ExamMetadata,
  items: PrintableQuestion[]
): Promise<{ equationCount: number }> {
  const { bytes, equationCount } = await generateHwpxBuffer(metadata, items);
  const arrayBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], { type: 'application/hwp+zip' });
  triggerDownload(blob, `${sanitizeFileBase(metadata.title)}.hwpx`);
  return { equationCount };
}

export function exportProjectToJson(snapshot: ProjectSnapshot): void {
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `${sanitizeFileBase(snapshot.metadata.title)}.twin-item.json`);
}

export function parseProjectJson(raw: string): ProjectSnapshot {
  const parsed = JSON.parse(raw) as Partial<ProjectSnapshot>;
  if (!parsed || !Array.isArray(parsed.questions) || !parsed.metadata) {
    throw new Error('올바른 twin-item JSON 백업 파일이 아닙니다.');
  }
  return {
    version: '1.0',
    exportedAt: parsed.exportedAt ?? new Date().toISOString(),
    metadata: parsed.metadata,
    questions: parsed.questions,
    twins: parsed.twins ?? {},
  };
}
