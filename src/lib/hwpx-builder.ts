import JSZip from 'jszip';
import { CIRCLED_NUMBERS, type ExamMetadata } from '@/types/exam';
import { latexToPlainMath } from '@/lib/math-render';
import {
  estimateEquationBox,
  latexToHwpScript,
  tokenizeMathSegments,
} from '@/lib/hwp-equation';
import type { PrintableQuestion } from '@/lib/exporters';

const OWPML_NAMESPACES = [
  'xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app"',
  'xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph"',
  'xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph"',
  'xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section"',
  'xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core"',
  'xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head"',
  'xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history"',
  'xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page"',
  'xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf"',
  'xmlns:dc="http://purl.org/dc/elements/1.1/"',
  'xmlns:opf="http://www.idpf.org/2007/opf/"',
  'xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/ooxmlchart"',
  'xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar"',
  'xmlns:epub="http://www.idpf.org/2007/ops"',
  'xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"',
].join(' ');

const FONT_LANGS = ['HANGUL', 'LATIN', 'HANJA', 'JAPANESE', 'OTHER', 'SYMBOL', 'USER'] as const;

type CharStyleId = 0 | 1 | 2 | 3 | 4;
// 0: Normal 10pt (#000000)
// 1: Bold 10.5pt (#172033)
// 2: Title Bold 16pt (#1D4ED8)
// 3: Section Heading Bold 11.5pt (#0284C7)
// 4: Muted Metadata 9pt (#475467)

type ParaStyleId = 0 | 1 | 2;
// 0: Justify / standard (160%)
// 1: Center-aligned (150%)
// 2: Indented left-aligned (155%)

interface HwpxParagraphSpec {
  rawText: string;
  charPr?: CharStyleId;
  paraPr?: ParaStyleId;
  pageBreak?: boolean;
  /** When false, renders rawText purely as plain text without scanning for `$...$`. */
  parseMath?: boolean;
  /** Optional display equation (centered native `<hp:equation>`). */
  displayEquationLatex?: string;
}

function sanitizeXmlText(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildFontfacesXml(): string {
  const faces = FONT_LANGS.map(
    (lang) =>
      `<hh:fontface lang="${lang}" fontCnt="2">` +
      `<hh:font id="0" face="함초롬돋움" type="TTF" isEmbedded="0"><hh:typeInfo familyType="FCAT_GOTHIC" weight="6" proportion="4" contrast="0" strokeVariation="1" armStyle="1" letterform="1" midline="1" xHeight="1"/></hh:font>` +
      `<hh:font id="1" face="함초롬바탕" type="TTF" isEmbedded="0"><hh:typeInfo familyType="FCAT_MYUNGJO" weight="6" proportion="4" contrast="0" strokeVariation="1" armStyle="1" letterform="1" midline="1" xHeight="1"/></hh:font>` +
      `</hh:fontface>`
  ).join('');
  return `<hh:fontfaces itemCnt="${FONT_LANGS.length}">${faces}</hh:fontfaces>`;
}

function buildCharPrXml(params: {
  id: number;
  height: number;
  color: string;
  fontId: 0 | 1;
  bold?: boolean;
}): string {
  const { id, height, color, fontId, bold } = params;
  return (
    `<hh:charPr id="${id}" height="${height}" textColor="${color}" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="2">` +
    `<hh:fontRef hangul="${fontId}" latin="${fontId}" hanja="${fontId}" japanese="${fontId}" other="${fontId}" symbol="${fontId}" user="${fontId}"/>` +
    `<hh:ratio hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/>` +
    `<hh:spacing hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>` +
    `<hh:relSz hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/>` +
    `<hh:offset hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>` +
    (bold ? '<hh:bold/>' : '') +
    `<hh:underline type="NONE" shape="SOLID" color="#000000"/>` +
    `<hh:strikeout shape="NONE" color="#000000"/>` +
    `<hh:outline type="NONE"/>` +
    `<hh:shadow type="NONE" color="#C0C0C0" offsetX="10" offsetY="10"/>` +
    `</hh:charPr>`
  );
}

function buildParaPrXml(params: {
  id: number;
  align: 'JUSTIFY' | 'CENTER' | 'LEFT';
  leftHwpUnit: number;
  lineSpacing: number;
  nextMargin?: number;
}): string {
  const { id, align, leftHwpUnit, lineSpacing, nextMargin = 0 } = params;
  const halfLeft = Math.round(leftHwpUnit / 2);
  const halfNext = Math.round(nextMargin / 2);
  return (
    `<hh:paraPr id="${id}" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0" textDir="LTR">` +
    `<hh:align horizontal="${align}" vertical="BASELINE"/>` +
    `<hh:heading type="NONE" idRef="0" level="0"/>` +
    `<hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="BREAK_WORD" widowOrphan="0" keepWithNext="0" keepLines="0" pageBreakBefore="0" lineWrap="BREAK"/>` +
    `<hh:autoSpacing eAsianEng="0" eAsianNum="0"/>` +
    `<hp:switch>` +
    `<hp:case hp:required-namespace="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar">` +
    `<hh:margin><hc:intent value="0" unit="HWPUNIT"/><hc:left value="${halfLeft}" unit="HWPUNIT"/><hc:right value="0" unit="HWPUNIT"/><hc:prev value="0" unit="HWPUNIT"/><hc:next value="${halfNext}" unit="HWPUNIT"/></hh:margin>` +
    `<hh:lineSpacing type="PERCENT" value="${lineSpacing}" unit="HWPUNIT"/>` +
    `</hp:case>` +
    `<hp:default>` +
    `<hh:margin><hc:intent value="0" unit="HWPUNIT"/><hc:left value="${leftHwpUnit}" unit="HWPUNIT"/><hc:right value="0" unit="HWPUNIT"/><hc:prev value="0" unit="HWPUNIT"/><hc:next value="${nextMargin}" unit="HWPUNIT"/></hh:margin>` +
    `<hh:lineSpacing type="PERCENT" value="${lineSpacing}" unit="HWPUNIT"/>` +
    `</hp:default>` +
    `</hp:switch>` +
    `<hh:border borderFillIDRef="2" offsetLeft="0" offsetRight="0" offsetTop="0" offsetBottom="0" connect="0" ignoreMargin="0"/>` +
    `</hh:paraPr>`
  );
}

function buildHeaderXml(): string {
  const charProperties = [
    buildCharPrXml({ id: 0, height: 1000, color: '#000000', fontId: 1 }),
    buildCharPrXml({ id: 1, height: 1050, color: '#172033', fontId: 0, bold: true }),
    buildCharPrXml({ id: 2, height: 1600, color: '#1D4ED8', fontId: 0, bold: true }),
    buildCharPrXml({ id: 3, height: 1150, color: '#0284C7', fontId: 0, bold: true }),
    buildCharPrXml({ id: 4, height: 900, color: '#475467', fontId: 0 }),
  ].join('');

  const paraProperties = [
    buildParaPrXml({ id: 0, align: 'JUSTIFY', leftHwpUnit: 0, lineSpacing: 160, nextMargin: 120 }),
    buildParaPrXml({ id: 1, align: 'CENTER', leftHwpUnit: 0, lineSpacing: 150, nextMargin: 200 }),
    buildParaPrXml({ id: 2, align: 'LEFT', leftHwpUnit: 1200, lineSpacing: 155, nextMargin: 100 }),
  ].join('');

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>` +
    `<hh:head ${OWPML_NAMESPACES} version="1.5" secCnt="1">` +
    `<hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/>` +
    `<hh:refList>` +
    buildFontfacesXml() +
    `<hh:borderFills itemCnt="2">` +
    `<hh:borderFill id="1" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">` +
    `<hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>` +
    `<hh:leftBorder type="NONE" width="0.1 mm" color="#000000"/><hh:rightBorder type="NONE" width="0.1 mm" color="#000000"/>` +
    `<hh:topBorder type="NONE" width="0.1 mm" color="#000000"/><hh:bottomBorder type="NONE" width="0.1 mm" color="#000000"/>` +
    `<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/>` +
    `</hh:borderFill>` +
    `<hh:borderFill id="2" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">` +
    `<hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>` +
    `<hh:leftBorder type="NONE" width="0.1 mm" color="#000000"/><hh:rightBorder type="NONE" width="0.1 mm" color="#000000"/>` +
    `<hh:topBorder type="NONE" width="0.1 mm" color="#000000"/><hh:bottomBorder type="NONE" width="0.1 mm" color="#000000"/>` +
    `<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/>` +
    `<hc:fillBrush><hc:winBrush faceColor="none" hatchColor="#999999" alpha="0"/></hc:fillBrush>` +
    `</hh:borderFill>` +
    `</hh:borderFills>` +
    `<hh:charProperties itemCnt="5">${charProperties}</hh:charProperties>` +
    `<hh:tabProperties itemCnt="3">` +
    `<hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/>` +
    `<hh:tabPr id="1" autoTabLeft="1" autoTabRight="0"/>` +
    `<hh:tabPr id="2" autoTabLeft="0" autoTabRight="1"/>` +
    `</hh:tabProperties>` +
    `<hh:numberings itemCnt="1">` +
    `<hh:numbering id="1" start="0">` +
    `<hh:paraHead start="1" level="1" align="LEFT" useInstWidth="1" autoIndent="1" widthAdjust="0" textOffsetType="PERCENT" textOffset="50" numFormat="DIGIT" charPrIDRef="4294967295" checkable="0">^1.</hh:paraHead>` +
    `<hh:paraHead start="1" level="2" align="LEFT" useInstWidth="1" autoIndent="1" widthAdjust="0" textOffsetType="PERCENT" textOffset="50" numFormat="HANGUL_SYLLABLE" charPrIDRef="4294967295" checkable="0">^2.</hh:paraHead>` +
    `<hh:paraHead start="1" level="3" align="LEFT" useInstWidth="1" autoIndent="1" widthAdjust="0" textOffsetType="PERCENT" textOffset="50" numFormat="DIGIT" charPrIDRef="4294967295" checkable="0">^3)</hh:paraHead>` +
    `<hh:paraHead start="1" level="4" align="LEFT" useInstWidth="1" autoIndent="1" widthAdjust="0" textOffsetType="PERCENT" textOffset="50" numFormat="HANGUL_SYLLABLE" charPrIDRef="4294967295" checkable="0">^4)</hh:paraHead>` +
    `<hh:paraHead start="1" level="5" align="LEFT" useInstWidth="1" autoIndent="1" widthAdjust="0" textOffsetType="PERCENT" textOffset="50" numFormat="DIGIT" charPrIDRef="4294967295" checkable="0">(^5)</hh:paraHead>` +
    `<hh:paraHead start="1" level="6" align="LEFT" useInstWidth="1" autoIndent="1" widthAdjust="0" textOffsetType="PERCENT" textOffset="50" numFormat="HANGUL_SYLLABLE" charPrIDRef="4294967295" checkable="0">(^6)</hh:paraHead>` +
    `<hh:paraHead start="1" level="7" align="LEFT" useInstWidth="1" autoIndent="1" widthAdjust="0" textOffsetType="PERCENT" textOffset="50" numFormat="CIRCLED_DIGIT" charPrIDRef="4294967295" checkable="1">^7</hh:paraHead>` +
    `<hh:paraHead start="1" level="8" align="LEFT" useInstWidth="1" autoIndent="1" widthAdjust="0" textOffsetType="PERCENT" textOffset="50" numFormat="CIRCLED_HANGUL_SYLLABLE" charPrIDRef="4294967295" checkable="1">^8</hh:paraHead>` +
    `<hh:paraHead start="1" level="9" align="LEFT" useInstWidth="1" autoIndent="1" widthAdjust="0" textOffsetType="PERCENT" textOffset="50" numFormat="HANGUL_JAMO" charPrIDRef="4294967295" checkable="0"/>` +
    `<hh:paraHead start="1" level="10" align="LEFT" useInstWidth="1" autoIndent="1" widthAdjust="0" textOffsetType="PERCENT" textOffset="50" numFormat="ROMAN_SMALL" charPrIDRef="4294967295" checkable="1"/>` +
    `</hh:numbering>` +
    `</hh:numberings>` +
    `<hh:paraProperties itemCnt="3">${paraProperties}</hh:paraProperties>` +
    `<hh:styles itemCnt="1">` +
    `<hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/>` +
    `</hh:styles>` +
    `</hh:refList>` +
    `<hh:compatibleDocument targetProgram="HWP201X"><hh:layoutCompatibility/></hh:compatibleDocument>` +
    `<hh:docOption><hh:linkinfo path="" pageInherit="0" footnoteInherit="0"/></hh:docOption>` +
    `<hh:metaTag>{"name":""}</hh:metaTag>` +
    `<hh:trackchageConfig flags="56"/>` +
    `</hh:head>`
  );
}

/**
 * Builds a native Hancom Office Hangul Equation Editor object (`<hp:equation>`).
 */
function buildEquationXml(
  latex: string,
  eqId: number,
  baseUnit: number,
  maxWidth: number
): string {
  const script = latexToHwpScript(latex);
  const { width, height, baseLine } = estimateEquationBox(script, baseUnit, maxWidth);
  return (
    `<hp:equation id="${eqId}" zOrder="0" numberingType="EQUATION" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" version="Equation Version 60" baseLine="${baseLine}" textColor="#000000" baseUnit="${baseUnit}" lineMode="CHAR" font="HYhwpEQ">` +
    `<hp:sz width="${width}" widthRelTo="ABSOLUTE" height="${height}" heightRelTo="ABSOLUTE" protect="0"/>` +
    `<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>` +
    `<hp:outMargin left="56" right="56" top="0" bottom="0"/>` +
    `<hp:shapeComment>수식입니다.</hp:shapeComment>` +
    `<hp:script>${sanitizeXmlText(script)}</hp:script>` +
    `</hp:equation>`
  );
}

/**
 * Builds `<hp:run>` content mixing plain `<hp:t>` nodes and native `<hp:equation>` nodes.
 */
function buildRichRunContent(
  spec: HwpxParagraphSpec,
  nextEqId: () => number,
  maxEqWidth: number
): string {
  if (spec.displayEquationLatex) {
    return `${buildEquationXml(spec.displayEquationLatex, nextEqId(), 1100, maxEqWidth)}<hp:t/>`;
  }

  if (!spec.rawText) {
    return '<hp:t/>';
  }

  if (spec.parseMath === false) {
    return `<hp:t>${sanitizeXmlText(spec.rawText)}</hp:t>`;
  }

  const segments = tokenizeMathSegments(spec.rawText);
  if (segments.length === 0) return '<hp:t/>';

  let xml = '';
  let lastWasEquation = false;

  for (const seg of segments) {
    if (seg.type === 'text') {
      if (seg.value.length > 0) {
        xml += `<hp:t>${sanitizeXmlText(seg.value)}</hp:t>`;
        lastWasEquation = false;
      }
    } else {
      const baseUnit = seg.type === 'display-math' ? 1100 : 1000;
      xml += buildEquationXml(seg.value, nextEqId(), baseUnit, maxEqWidth);
      lastWasEquation = true;
    }
  }

  if (lastWasEquation) {
    xml += '<hp:t/>';
  }
  return xml || '<hp:t/>';
}

function buildParagraphXml(
  spec: HwpxParagraphSpec,
  paraId: number,
  nextEqId: () => number,
  maxEqWidth: number
): string {
  const charPr = spec.charPr ?? 0;
  const paraPr = spec.paraPr ?? 0;
  const pageBreak = spec.pageBreak ? '1' : '0';
  const runBody = buildRichRunContent(spec, nextEqId, maxEqWidth);

  return `<hp:p id="${paraId}" paraPrIDRef="${paraPr}" styleIDRef="0" pageBreak="${pageBreak}" columnBreak="0" merged="0"><hp:run charPrIDRef="${charPr}">${runBody}</hp:run></hp:p>`;
}

/**
 * Splits a multi-line string containing `$...$` and `$$...$$` into paragraph specs so that
 * display equations (`$$...$$`) become clean centered `<hp:equation>` paragraphs while inline
 * equations (`$...$`) remain embedded inline inside text runs.
 */
function pushRichTextParagraphs(
  target: HwpxParagraphSpec[],
  text: string,
  options: {
    prefix?: string;
    suffix?: string;
    charPr?: CharStyleId;
    firstLineCharPr?: CharStyleId;
    paraPr?: ParaStyleId;
  } = {}
): void {
  const { prefix = '', suffix = '', charPr = 0, firstLineCharPr, paraPr = 0 } = options;

  // First split by display math blocks (`$$...$$` or `\[...\]`)
  const blockRegex = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g;
  const chunks: Array<{ kind: 'text' | 'display'; value: string }> = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      chunks.push({ kind: 'text', value: text.slice(lastIdx, match.index) });
    }
    const expr = (match[1] ?? match[2] ?? '').trim();
    if (expr) {
      chunks.push({ kind: 'display', value: expr });
    }
    lastIdx = blockRegex.lastIndex;
  }
  if (lastIdx < text.length) {
    chunks.push({ kind: 'text', value: text.slice(lastIdx) });
  }

  const emitted: HwpxParagraphSpec[] = [];

  for (const chunk of chunks) {
    if (chunk.kind === 'display') {
      emitted.push({
        rawText: '',
        displayEquationLatex: chunk.value,
        charPr: 0,
        paraPr: 1,
      });
    } else {
      const lines = chunk.value.split('\n');
      for (const rawLine of lines) {
        const trimmed = rawLine.trim();
        if (!trimmed) continue;
        emitted.push({
          rawText: trimmed,
          charPr,
          paraPr,
        });
      }
    }
  }

  if (emitted.length === 0) {
    target.push({
      rawText: `${prefix}${suffix}`.trim(),
      charPr: firstLineCharPr ?? charPr,
      paraPr,
    });
    return;
  }

  // Attach prefix to the first non-display paragraph (or prepend a line if first is display)
  if (prefix) {
    if (emitted[0].displayEquationLatex) {
      emitted.unshift({
        rawText: prefix.trim(),
        charPr: firstLineCharPr ?? charPr,
        paraPr,
      });
    } else {
      emitted[0].rawText = `${prefix}${emitted[0].rawText}`;
      if (firstLineCharPr !== undefined) emitted[0].charPr = firstLineCharPr;
    }
  } else if (firstLineCharPr !== undefined && !emitted[0].displayEquationLatex) {
    emitted[0].charPr = firstLineCharPr;
  }

  // Attach suffix (e.g. `[3점]`) to the last non-display paragraph, or add a compact trailing line
  if (suffix) {
    const last = emitted[emitted.length - 1];
    if (last.displayEquationLatex) {
      emitted.push({
        rawText: suffix.trim(),
        charPr: 4,
        paraPr: 0,
        parseMath: false,
      });
    } else {
      last.rawText = `${last.rawText}${suffix}`;
    }
  }

  target.push(...emitted);
}

export function buildHwpxParagraphs(
  metadata: ExamMetadata,
  items: PrintableQuestion[]
): HwpxParagraphSpec[] {
  const paras: HwpxParagraphSpec[] = [];
  const totalScore = items.reduce((sum, item) => sum + item.score, 0);

  paras.push({
    rawText: metadata.title || '모의평가 문제지',
    charPr: 2,
    paraPr: 1,
    parseMath: false,
  });
  paras.push({
    rawText: `${metadata.subject}  |  ${metadata.subtitle}`,
    charPr: 3,
    paraPr: 1,
    parseMath: false,
  });
  paras.push({
    rawText: `${metadata.grade} · ${metadata.date} · 출제: ${metadata.teacher} · 제한시간 ${metadata.durationMinutes}분 · 총 ${items.length}문항 (${totalScore}점)`,
    charPr: 4,
    paraPr: 1,
    parseMath: false,
  });
  paras.push({
    rawText: '────────────────────────────────────────',
    charPr: 4,
    paraPr: 1,
    parseMath: false,
  });
  paras.push({ rawText: '', parseMath: false });

  for (const item of items) {
    pushRichTextParagraphs(paras, item.stem, {
      prefix: `${item.number}. `,
      suffix: `  [${item.score}점]`,
      charPr: 0,
      firstLineCharPr: 1,
      paraPr: 0,
    });

    if (item.boxKind !== 'none' && item.boxContent.trim()) {
      paras.push({
        rawText: `< ${item.boxKind} >`,
        charPr: 1,
        paraPr: 1,
        parseMath: false,
      });
      pushRichTextParagraphs(paras, item.boxContent, {
        charPr: 0,
        paraPr: 2,
      });
    }

    if (item.type === 'multiple_choice' && item.choices.length > 0) {
      const choicesJoined = item.choices
        .map((c, idx) => `${CIRCLED_NUMBERS[idx] ?? `(${idx + 1})`} ${c}`)
        .join('    ');
      paras.push({
        rawText: choicesJoined,
        charPr: 0,
        paraPr: 2,
      });
    } else {
      paras.push({
        rawText:
          item.type === 'short_answer'
            ? '[단답형]  답 : ________________________'
            : '[서술형]  풀이 과정과 답을 서술하시오.',
        charPr: 4,
        paraPr: 2,
        parseMath: false,
      });
    }

    paras.push({ rawText: '', parseMath: false });
  }

  let insertedAnswerBreak = false;

  if (metadata.showAnswerKey) {
    paras.push({
      rawText: '[빠른 정답표]',
      charPr: 2,
      paraPr: 0,
      pageBreak: true,
      parseMath: false,
    });
    insertedAnswerBreak = true;

    for (const item of items) {
      paras.push({
        rawText: `${item.number}번  정답: ${item.answer || '-'}   (${item.score}점 · ${item.topic} · ${item.difficulty})`,
        charPr: 0,
        paraPr: 2,
      });
    }
    paras.push({ rawText: '', parseMath: false });
  }

  if (metadata.showSolutions) {
    paras.push({
      rawText: '[정답 및 상세 해설]',
      charPr: 2,
      paraPr: 0,
      pageBreak: !insertedAnswerBreak,
      parseMath: false,
    });

    for (const item of items) {
      paras.push({
        rawText: `${item.number}번. 정답: ${item.answer || '-'}  [${item.topic} · ${item.difficulty} · ${item.score}점]`,
        charPr: 3,
        paraPr: 0,
      });
      pushRichTextParagraphs(paras, item.explanation || '해설 없음', {
        charPr: 0,
        paraPr: 2,
      });
      if (metadata.showHints && item.hint.trim()) {
        pushRichTextParagraphs(paras, item.hint, {
          prefix: '[힌트] ',
          charPr: 4,
          paraPr: 2,
        });
      }
      paras.push({ rawText: '', parseMath: false });
    }
  }

  return paras;
}

function buildSection0Xml(
  metadata: ExamMetadata,
  paras: HwpxParagraphSpec[]
): { xml: string; equationCount: number } {
  const colCount = metadata.columns === 2 ? 2 : 1;
  const colGap = colCount === 2 ? 1134 : 0;
  // Available column width in HWPUNIT: A4 width (59528) - margins (5669*2) = 48190
  const maxEqWidth = colCount === 2 ? 22000 : 45000;

  let eqCounter = 100001;
  const nextEqId = () => eqCounter++;

  const firstSpec = paras[0] ?? {
    rawText: metadata.title || '시험지',
    charPr: 2 as CharStyleId,
    paraPr: 1 as ParaStyleId,
    parseMath: false,
  };
  const firstRunBody = buildRichRunContent(firstSpec, nextEqId, maxEqWidth);

  const secPrXml =
    `<hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">` +
    `<hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/>` +
    `<hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>` +
    `<hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>` +
    `<hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/>` +
    `<hp:pagePr landscape="WIDELY" width="59528" height="84186" gutterType="LEFT_ONLY">` +
    `<hp:margin header="4252" footer="4252" gutter="0" left="5669" right="5669" top="5668" bottom="4252"/>` +
    `</hp:pagePr>` +
    `<hp:footNotePr>` +
    `<hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/>` +
    `<hp:noteLine length="-1" type="SOLID" width="0.12 mm" color="#000000"/>` +
    `<hp:noteSpacing betweenNotes="283" belowLine="567" aboveLine="850"/>` +
    `<hp:numbering type="CONTINUOUS" newNum="1"/>` +
    `<hp:placement place="EACH_COLUMN" beneathText="0"/>` +
    `</hp:footNotePr>` +
    `<hp:endNotePr>` +
    `<hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/>` +
    `<hp:noteLine length="14692344" type="SOLID" width="0.12 mm" color="#000000"/>` +
    `<hp:noteSpacing betweenNotes="0" belowLine="567" aboveLine="850"/>` +
    `<hp:numbering type="CONTINUOUS" newNum="1"/>` +
    `<hp:placement place="END_OF_DOCUMENT" beneathText="0"/>` +
    `</hp:endNotePr>` +
    `<hp:pageBorderFill type="BOTH" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"><hp:offset left="1417" right="1417" top="1417" bottom="1417"/></hp:pageBorderFill>` +
    `<hp:pageBorderFill type="EVEN" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"><hp:offset left="1417" right="1417" top="1417" bottom="1417"/></hp:pageBorderFill>` +
    `<hp:pageBorderFill type="ODD" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"><hp:offset left="1417" right="1417" top="1417" bottom="1417"/></hp:pageBorderFill>` +
    `</hp:secPr>`;

  const firstParagraphXml =
    `<hp:p id="0" paraPrIDRef="${firstSpec.paraPr ?? 1}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">` +
    `<hp:run charPrIDRef="0">${secPrXml}<hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="${colCount}" sameSz="1" sameGap="${colGap}"/></hp:ctrl></hp:run>` +
    `<hp:run charPrIDRef="${firstSpec.charPr ?? 2}">${firstRunBody}</hp:run>` +
    `</hp:p>`;

  const restParagraphsXml = paras
    .slice(1)
    .map((spec, idx) => buildParagraphXml(spec, idx + 1, nextEqId, maxEqWidth))
    .join('');

  const xml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>` +
    `<hs:sec ${OWPML_NAMESPACES}>` +
    firstParagraphXml +
    restParagraphsXml +
    `</hs:sec>`;

  return { xml, equationCount: eqCounter - 100001 };
}

function buildContentHpfXml(metadata: ExamMetadata): string {
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const titleText = sanitizeXmlText(metadata.title || 'TwinItem 시험지');
  const creator = sanitizeXmlText(metadata.teacher || 'TwinItem');

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>` +
    `<opf:package ${OWPML_NAMESPACES} version="" unique-identifier="" id="">` +
    `<opf:metadata>` +
    `<opf:title>${titleText}</opf:title>` +
    `<opf:language>ko</opf:language>` +
    `<opf:meta name="creator" content="text">${creator}</opf:meta>` +
    `<opf:meta name="subject" content="text">${sanitizeXmlText(metadata.subject || '')}</opf:meta>` +
    `<opf:meta name="description" content="text">${sanitizeXmlText(metadata.subtitle || '')}</opf:meta>` +
    `<opf:meta name="lastsaveby" content="text">${creator}</opf:meta>` +
    `<opf:meta name="CreatedDate" content="text">${nowIso}</opf:meta>` +
    `<opf:meta name="ModifiedDate" content="text">${nowIso}</opf:meta>` +
    `<opf:meta name="date" content="text">${sanitizeXmlText(metadata.date || nowIso)}</opf:meta>` +
    `<opf:meta name="keyword" content="text">TwinItem</opf:meta>` +
    `</opf:metadata>` +
    `<opf:manifest>` +
    `<opf:item id="header" href="Contents/header.xml" media-type="application/xml"/>` +
    `<opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/>` +
    `<opf:item id="settings" href="settings.xml" media-type="application/xml"/>` +
    `</opf:manifest>` +
    `<opf:spine>` +
    `<opf:itemref idref="header" linear="yes"/>` +
    `<opf:itemref idref="section0" linear="yes"/>` +
    `</opf:spine>` +
    `</opf:package>`
  );
}

/**
 * Generates a Hancom Office Hangul (OWPML 1.5 / KS X 6101) compliant .hwpx ZIP archive
 * with native editable Hangul Equation Editor objects (`<hp:equation>`) for all LaTeX formulas.
 */
export async function generateHwpxBuffer(
  metadata: ExamMetadata,
  items: PrintableQuestion[]
): Promise<{ bytes: Uint8Array; equationCount: number }> {
  const paras = buildHwpxParagraphs(metadata, items);
  const { xml: section0Xml, equationCount } = buildSection0Xml(metadata, paras);

  const versionXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>` +
    `<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="1" buildNumber="0" os="1" xmlVersion="1.5" application="Hancom Office Hangul" appVersion="13, 0, 0, 1408 WIN32LEWindows_10"/>`;

  const settingsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>` +
    `<ha:HWPApplicationSetting xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0">` +
    `<ha:CaretPosition listIDRef="0" paraIDRef="0" pos="0"/>` +
    `</ha:HWPApplicationSetting>`;

  const containerXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>` +
    `<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf">` +
    `<ocf:rootfiles>` +
    `<ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/>` +
    `<ocf:rootfile full-path="Preview/PrvText.txt" media-type="text/plain"/>` +
    `<ocf:rootfile full-path="META-INF/container.rdf" media-type="application/rdf+xml"/>` +
    `</ocf:rootfiles>` +
    `</ocf:container>`;

  const containerRdf =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>` +
    `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
    `<rdf:Description rdf:about=""><ns0:hasPart xmlns:ns0="http://www.hancom.co.kr/hwpml/2016/meta/pkg#" rdf:resource="Contents/header.xml"/></rdf:Description>` +
    `<rdf:Description rdf:about="Contents/header.xml"><rdf:type rdf:resource="http://www.hancom.co.kr/hwpml/2016/meta/pkg#HeaderFile"/></rdf:Description>` +
    `<rdf:Description rdf:about=""><ns0:hasPart xmlns:ns0="http://www.hancom.co.kr/hwpml/2016/meta/pkg#" rdf:resource="Contents/section0.xml"/></rdf:Description>` +
    `<rdf:Description rdf:about="Contents/section0.xml"><rdf:type rdf:resource="http://www.hancom.co.kr/hwpml/2016/meta/pkg#SectionFile"/></rdf:Description>` +
    `<rdf:Description rdf:about=""><rdf:type rdf:resource="http://www.hancom.co.kr/hwpml/2016/meta/pkg#Document"/></rdf:Description>` +
    `</rdf:RDF>`;

  const manifestXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>` +
    `<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>`;

  const previewText = paras
    .map((p) => (p.displayEquationLatex ? latexToPlainMath(p.displayEquationLatex) : latexToPlainMath(p.rawText)))
    .join('\r\n');

  const zip = new JSZip();
  zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE', createFolders: false });
  zip.file('version.xml', versionXml, { compression: 'DEFLATE', createFolders: false });
  zip.file('settings.xml', settingsXml, { compression: 'DEFLATE', createFolders: false });
  zip.file('META-INF/container.xml', containerXml, { compression: 'DEFLATE', createFolders: false });
  zip.file('META-INF/container.rdf', containerRdf, { compression: 'DEFLATE', createFolders: false });
  zip.file('META-INF/manifest.xml', manifestXml, { compression: 'DEFLATE', createFolders: false });
  zip.file('Contents/content.hpf', buildContentHpfXml(metadata), {
    compression: 'DEFLATE',
    createFolders: false,
  });
  zip.file('Contents/header.xml', buildHeaderXml(), {
    compression: 'DEFLATE',
    createFolders: false,
  });
  zip.file('Contents/section0.xml', section0Xml, {
    compression: 'DEFLATE',
    createFolders: false,
  });
  zip.file('Preview/PrvText.txt', previewText, { compression: 'DEFLATE', createFolders: false });

  const bytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    mimeType: 'application/hwp+zip',
  });

  return { bytes, equationCount };
}
