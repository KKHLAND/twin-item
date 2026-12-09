import JSZip from 'jszip';
import { CIRCLED_NUMBERS, type ExamMetadata } from '@/types/exam';
import { latexToPlainMath } from '@/lib/math-render';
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
// 2: Indented left-aligned (150%)

interface HwpxLine {
  text: string;
  charPr?: CharStyleId;
  paraPr?: ParaStyleId;
  pageBreak?: boolean;
}

function sanitizeXmlText(raw: string): string {
  // Strip XML 1.0 illegal control characters while preserving tab/newline/CR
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

function buildParagraphXml(line: HwpxLine, id: number): string {
  const charPr = line.charPr ?? 0;
  const paraPr = line.paraPr ?? 0;
  const pageBreak = line.pageBreak ? '1' : '0';
  const textNode = line.text.length > 0 ? `<hp:t>${sanitizeXmlText(line.text)}</hp:t>` : '<hp:t/>';

  return `<hp:p id="${id}" paraPrIDRef="${paraPr}" styleIDRef="0" pageBreak="${pageBreak}" columnBreak="0" merged="0"><hp:run charPrIDRef="${charPr}">${textNode}</hp:run></hp:p>`;
}

function buildSection0Xml(metadata: ExamMetadata, lines: HwpxLine[]): string {
  const colCount = metadata.columns === 2 ? 2 : 1;
  const colGap = colCount === 2 ? 1134 : 0;

  const firstLine = lines[0] ?? { text: metadata.title || '시험지', charPr: 2, paraPr: 1 };
  const firstTextNode =
    firstLine.text.length > 0 ? `<hp:t>${sanitizeXmlText(firstLine.text)}</hp:t>` : '<hp:t/>';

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
    `<hp:p id="0" paraPrIDRef="${firstLine.paraPr ?? 1}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">` +
    `<hp:run charPrIDRef="0">${secPrXml}<hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="${colCount}" sameSz="1" sameGap="${colGap}"/></hp:ctrl></hp:run>` +
    `<hp:run charPrIDRef="${firstLine.charPr ?? 2}">${firstTextNode}</hp:run>` +
    `</hp:p>`;

  const restParagraphsXml = lines
    .slice(1)
    .map((line, idx) => buildParagraphXml(line, idx + 1))
    .join('');

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>` +
    `<hs:sec ${OWPML_NAMESPACES}>` +
    firstParagraphXml +
    restParagraphsXml +
    `</hs:sec>`
  );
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

export function buildHwpxLines(
  metadata: ExamMetadata,
  items: PrintableQuestion[]
): HwpxLine[] {
  const lines: HwpxLine[] = [];
  const totalScore = items.reduce((sum, item) => sum + item.score, 0);

  lines.push({ text: metadata.title || '모의평가 문제지', charPr: 2, paraPr: 1 });
  lines.push({
    text: `${metadata.subject}  |  ${metadata.subtitle}`,
    charPr: 3,
    paraPr: 1,
  });
  lines.push({
    text: `${metadata.grade} · ${metadata.date} · 출제: ${metadata.teacher} · 제한시간 ${metadata.durationMinutes}분 · 총 ${items.length}문항 (${totalScore}점)`,
    charPr: 4,
    paraPr: 1,
  });
  lines.push({ text: '────────────────────────────────────────', charPr: 4, paraPr: 1 });
  lines.push({ text: '' });

  for (const item of items) {
    const stemPlain = latexToPlainMath(item.stem).split('\n');
    stemPlain.forEach((line, idx) => {
      const prefix = idx === 0 ? `${item.number}. ` : '   ';
      const suffix = idx === stemPlain.length - 1 ? `  [${item.score}점]` : '';
      lines.push({
        text: `${prefix}${line}${suffix}`,
        charPr: idx === 0 ? 1 : 0,
        paraPr: 0,
      });
    });

    if (item.boxKind !== 'none' && item.boxContent.trim()) {
      lines.push({
        text: `< ${item.boxKind} >`,
        charPr: 1,
        paraPr: 1,
      });
      for (const boxLine of latexToPlainMath(item.boxContent).split('\n')) {
        lines.push({ text: boxLine, charPr: 0, paraPr: 2 });
      }
    }

    if (item.type === 'multiple_choice' && item.choices.length > 0) {
      const choicesLine = item.choices
        .map((c, idx) => `${CIRCLED_NUMBERS[idx] ?? `(${idx + 1})`} ${latexToPlainMath(c)}`)
        .join('    ');
      lines.push({ text: choicesLine, charPr: 0, paraPr: 2 });
    } else {
      lines.push({
        text:
          item.type === 'short_answer'
            ? '[단답형]  답 : ________________________'
            : '[서술형]  풀이 과정과 답을 서술하시오.',
        charPr: 4,
        paraPr: 2,
      });
    }

    lines.push({ text: '' });
  }

  let insertedAnswerBreak = false;

  if (metadata.showAnswerKey) {
    lines.push({
      text: '[빠른 정답표]',
      charPr: 2,
      paraPr: 0,
      pageBreak: true,
    });
    insertedAnswerBreak = true;

    for (const item of items) {
      lines.push({
        text: `${item.number}번  정답: ${latexToPlainMath(item.answer) || '-'}   (${item.score}점 · ${item.topic} · ${item.difficulty})`,
        charPr: 0,
        paraPr: 2,
      });
    }
    lines.push({ text: '' });
  }

  if (metadata.showSolutions) {
    lines.push({
      text: '[정답 및 상세 해설]',
      charPr: 2,
      paraPr: 0,
      pageBreak: !insertedAnswerBreak,
    });

    for (const item of items) {
      lines.push({
        text: `${item.number}번. 정답: ${latexToPlainMath(item.answer) || '-'}  [${item.topic} · ${item.difficulty} · ${item.score}점]`,
        charPr: 3,
        paraPr: 0,
      });
      for (const expLine of latexToPlainMath(item.explanation || '해설 없음').split('\n')) {
        lines.push({ text: expLine, charPr: 0, paraPr: 2 });
      }
      if (metadata.showHints && item.hint.trim()) {
        lines.push({
          text: `[힌트] ${latexToPlainMath(item.hint)}`,
          charPr: 4,
          paraPr: 2,
        });
      }
      lines.push({ text: '' });
    }
  }

  return lines;
}

/**
 * Generates a Hancom Office Hangul (OWPML 1.5 / KS X 6101) compliant .hwpx ZIP archive.
 * Ensures `mimetype` is the very first uncompressed (STORE) entry and all mandatory
 * OCF / OPF / RDF / Header / Section / Settings files are present and valid.
 */
export async function generateHwpxBuffer(
  metadata: ExamMetadata,
  items: PrintableQuestion[]
): Promise<Uint8Array> {
  const lines = buildHwpxLines(metadata, items);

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

  const previewText = lines.map((l) => l.text).join('\r\n');

  const zip = new JSZip();
  // OCF Requirement: `mimetype` MUST be the very first entry, uncompressed (STORE), no folder entries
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
  zip.file('Contents/section0.xml', buildSection0Xml(metadata, lines), {
    compression: 'DEFLATE',
    createFolders: false,
  });
  zip.file('Preview/PrvText.txt', previewText, { compression: 'DEFLATE', createFolders: false });

  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    mimeType: 'application/hwp+zip',
  });
}
