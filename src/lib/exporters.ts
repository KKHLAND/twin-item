'use client';

import JSZip from 'jszip';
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

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildHwpxParagraphXml(text: string, id: number, bold = false): string {
  const charPrIDRef = bold ? '1' : '0';
  return `<hp:p id="${id}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${charPrIDRef}"><hp:t>${escapeXml(text)}</hp:t></hp:run></hp:p>`;
}

/**
 * Exports a clean OWPML-compliant Hancom Hangul (.hwpx) archive containing
 * the exam header, questions, <보기> blocks, choices, answer key, and solutions.
 */
export async function exportExamToHwpx(
  metadata: ExamMetadata,
  items: PrintableQuestion[]
): Promise<void> {
  const lines: Array<{ text: string; bold?: boolean }> = [];

  lines.push({ text: metadata.title, bold: true });
  lines.push({
    text: `${metadata.subject} | ${metadata.subtitle} (${metadata.grade}, ${metadata.date}, 출제: ${metadata.teacher}, 제한시간 ${metadata.durationMinutes}분)`,
  });
  lines.push({ text: '────────────────────────────────────────────────────────' });
  lines.push({ text: '' });

  for (const item of items) {
    const stemPlain = latexToPlainMath(item.stem).split('\n');
    stemPlain.forEach((line, idx) => {
      const prefix = idx === 0 ? `${item.number}. ` : '   ';
      const suffix = idx === stemPlain.length - 1 ? `  [${item.score}점]` : '';
      lines.push({ text: `${prefix}${line}${suffix}`, bold: idx === 0 });
    });

    if (item.boxKind !== 'none' && item.boxContent.trim()) {
      lines.push({ text: `  ┌────────── < ${item.boxKind} > ──────────┐`, bold: true });
      for (const boxLine of latexToPlainMath(item.boxContent).split('\n')) {
        lines.push({ text: `  │  ${boxLine}` });
      }
      lines.push({ text: '  └───────────────────────────────┘' });
    }

    if (item.type === 'multiple_choice' && item.choices.length > 0) {
      const choicesLine = item.choices
        .map((c, idx) => `${CIRCLED_NUMBERS[idx] ?? `(${idx + 1})`} ${latexToPlainMath(c)}`)
        .join('    ');
      lines.push({ text: `   ${choicesLine}` });
    } else {
      lines.push({
        text:
          item.type === 'short_answer'
            ? '   [단답형] 답: ____________________'
            : '   [서술형] 풀이 과정과 답을 서술하시오.',
      });
    }
    lines.push({ text: '' });
  }

  if (metadata.showAnswerKey) {
    lines.push({ text: '════════════════════════════════════════════════════════' });
    lines.push({ text: '[빠른 정답표]', bold: true });
    const summary = items
      .map((item) => `${item.number}번: ${latexToPlainMath(item.answer) || '-'} (${item.score}점)`)
      .join('   |   ');
    lines.push({ text: summary });
    lines.push({ text: '' });
  }

  if (metadata.showSolutions) {
    lines.push({ text: '[정답 및 상세 해설]', bold: true });
    for (const item of items) {
      lines.push({
        text: `${item.number}번. 정답: ${latexToPlainMath(item.answer) || '-'}  [${item.topic} · ${item.difficulty}]`,
        bold: true,
      });
      for (const expLine of latexToPlainMath(item.explanation || '해설 없음').split('\n')) {
        lines.push({ text: `   ${expLine}` });
      }
      if (metadata.showHints && item.hint.trim()) {
        lines.push({ text: `   [힌트] ${latexToPlainMath(item.hint)}` });
      }
      lines.push({ text: '' });
    }
  }

  const paragraphsXml = lines
    .map((line, idx) => buildHwpxParagraphXml(line.text, idx + 1, Boolean(line.bold)))
    .join('\n    ');

  const sectionXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hs:sec xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core">
  <hp:p id="0" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0">
        <hp:pagePr landscape="WIDELY" width="59528" height="84188" gutterType="LEFT_ONLY">
          <hp:margin header="4252" footer="4252" gutter="0" left="5669" right="5669" top="5669" bottom="5669"/>
        </hp:pagePr>
      </hp:secPr>
      <hp:ctrl>
        <hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="${metadata.columns}" sameSz="1" sameGap="1134"/>
      </hp:ctrl>
    </hp:run>
  </hp:p>
  ${paragraphsXml}
</hs:sec>`;

  const headerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hh:head xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" version="1.4" secCnt="1">
  <hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/>
  <hh:refList>
    <hh:fontfaces itemCnt="1">
      <hh:fontface lang="HANGUL" fontCnt="1">
        <hh:font id="0" face="함초롬바탕" type="TTF" isEmbedded="0"/>
      </hh:fontface>
    </hh:fontfaces>
    <hh:charProperties itemCnt="2">
      <hh:charPr id="0" height="1000" textColor="#172033" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="0">
        <hh:fontRef hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>
      </hh:charPr>
      <hh:charPr id="1" height="1100" textColor="#172033" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="0">
        <hh:fontRef hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>
        <hh:bold/>
      </hh:charPr>
    </hh:charProperties>
    <hh:paraProperties itemCnt="1">
      <hh:paraPr id="0" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0">
        <hh:align horizontal="JUSTIFY" vertical="BASELINE"/>
        <hh:lineSpacing type="PERCENT" value="160" unit="HWPUNIT"/>
      </hh:paraPr>
    </hh:paraProperties>
    <hh:styles itemCnt="1">
      <hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042"/>
    </hh:styles>
  </hh:refList>
</hh:head>`;

  const contentHpf = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<opf:package xmlns:opf="http://www.idpf.org/2007/opf/" version="" unique-identifier="" id="">
  <opf:metadata>
    <opf:title>${escapeXml(metadata.title)}</opf:title>
    <opf:language>ko</opf:language>
  </opf:metadata>
  <opf:manifest>
    <opf:item id="header" href="Contents/header.xml" media-type="application/xml"/>
    <opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/>
  </opf:manifest>
  <opf:spine>
    <opf:itemref idref="header" linear="yes"/>
    <opf:itemref idref="section0" linear="yes"/>
  </opf:spine>
</opf:package>`;

  const containerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf">
  <ocf:rootfiles>
    <ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/>
  </ocf:rootfiles>
</ocf:container>`;

  const manifestXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>`;

  const versionXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="1" buildNumber="0" os="1" xmlVersion="1.4" application="twin-item" appVersion="1.0.0"/>`;

  const zip = new JSZip();
  zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' });
  zip.file('version.xml', versionXml);
  zip.file('META-INF/container.xml', containerXml);
  zip.file('META-INF/manifest.xml', manifestXml);
  zip.file('Contents/content.hpf', contentHpf);
  zip.file('Contents/header.xml', headerXml);
  zip.file('Contents/section0.xml', sectionXml);
  zip.file('Preview/PrvText.txt', lines.map((l) => l.text).join('\n'));

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/hwp+zip',
  });
  triggerDownload(blob, `${sanitizeFileBase(metadata.title)}.hwpx`);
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
