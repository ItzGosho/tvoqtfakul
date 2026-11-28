// Прави документацията за турнира (.docx) от dokumentaciya.md:
// Times New Roman 12, междуредие 1.5, А4, полета 2 см (изискване на регламента).
//   node docs/turnir/build-docx.mjs [вход.md] [изход.docx]
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

const here = dirname(fileURLToPath(import.meta.url));
const input = process.argv[2] ?? join(here, 'dokumentaciya.md');
const output = process.argv[3] ?? join(here, 'Tvoqtfakul-dokumentaciya.docx');
const FONT = 'Times New Roman';
const SIZE = 24; // половин пунктове → 12 pt
const LINE = 360; // 1.5 реда

const md = readFileSync(input, 'utf8')
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/\{\{(\w+)\}\}/g, '[$1]'); // личните данни са само в PDF-а (build-pdf.mjs)

/** **удебелен**, `код` → TextRun-ове. */
function runs(text, extra = {}) {
  const out = [];
  for (const part of text.split(/(\*\*[^*]+\*\*|`[^`]+`)/)) {
    if (!part) continue;
    if (part.startsWith('**'))
      out.push(new TextRun({ text: part.slice(2, -2), bold: true, font: FONT, size: SIZE, ...extra }));
    else if (part.startsWith('`'))
      out.push(new TextRun({ text: part.slice(1, -1), font: 'Courier New', size: SIZE - 2, ...extra }));
    else out.push(new TextRun({ text: part, font: FONT, size: SIZE, ...extra }));
  }
  return out;
}

const para = (text, opts = {}) =>
  new Paragraph({
    children: runs(text),
    spacing: { line: LINE, after: 60 },
    alignment: AlignmentType.JUSTIFIED,
    ...opts,
  });

function table(rows) {
  const cells = rows
    .filter((r) => !/^\|\s*-+/.test(r))
    .map((r) =>
      r
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((c) => c.trim()),
    );
  const border = { style: BorderStyle.SINGLE, size: 4, color: '808080' };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: cells.map(
      (row, i) =>
        new TableRow({
          children: row.map(
            (c) =>
              new TableCell({
                borders: { top: border, bottom: border, left: border, right: border },
                children: [new Paragraph({ children: runs(c, i === 0 ? { bold: true } : {}), spacing: { line: 276 } })],
              }),
          ),
        }),
    ),
  });
}

// Сливане на пренесените редове: продължение на абзац или на точка от списък.
const special = (l) => !l.trim() || /^(#{1,3} |```|\||\s*[-*] |\d+\. |\[(Снимк|Схема)|!\[)/.test(l);
const lines = [];
for (const l of md.split('\n')) {
  const prev = lines.at(-1);
  if (
    prev !== undefined &&
    prev.trim() &&
    !special(l) &&
    !prev.startsWith('|') &&
    !prev.startsWith('#') &&
    !prev.startsWith('```') &&
    !/^\[(Снимк|Схема)/.test(prev)
  )
    lines[lines.length - 1] = `${prev.trimEnd()} ${l.trim()}`;
  else lines.push(l);
}
const children = [];
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  if (!line.trim()) continue;
  if (line.startsWith('```')) {
    const code = [];
    while (++i < lines.length && !lines[i].startsWith('```')) code.push(lines[i]);
    for (const c of code)
      children.push(new Paragraph({ children: [new TextRun({ text: c, font: 'Courier New', size: 20 })] }));
    continue;
  }
  if (line.startsWith('|')) {
    const rows = [];
    while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
    i--;
    children.push(table(rows), new Paragraph({ children: [], spacing: { after: 60 } }));
    continue;
  }
  const h = line.match(/^(#{1,3}) (.*)/);
  if (h) {
    const level = h[1].length;
    children.push(
      new Paragraph({
        heading: [HeadingLevel.TITLE, HeadingLevel.HEADING_1, HeadingLevel.HEADING_2][level - 1],
        alignment: level === 1 ? AlignmentType.CENTER : AlignmentType.LEFT,
        spacing: { before: level === 1 ? 0 : 160, after: 80, line: LINE },
        children: [new TextRun({ text: h[2], bold: true, font: FONT, size: level === 1 ? 32 : SIZE, color: '000000' })],
      }),
    );
    continue;
  }
  const bullet = line.match(/^(\s*)[-*] (.*)/);
  if (bullet) {
    children.push(para(bullet[2], { bullet: { level: bullet[1].length >= 2 ? 1 : 0 }, alignment: AlignmentType.LEFT }));
    continue;
  }
  const num = line.match(/^\d+\. (.*)/);
  if (num) {
    children.push(para(num[1], { numbering: { reference: 'num', level: 0 }, alignment: AlignmentType.LEFT }));
    continue;
  }
  // ![подпис](snimki/файл.png) → снимка на цялата ширина (16,5 см) с подпис отдолу.
  const pic = line.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
  if (pic) {
    const data = readFileSync(join(here, pic[2]));
    const w = data.readUInt32BE(16),
      h = data.readUInt32BE(20);
    const width = 624; // px при 96 dpi ≈ 16,5 см
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 120 },
        children: [new ImageRun({ type: 'png', data, transformation: { width, height: Math.round((width * h) / w) } })],
      }),
    );
    if (pic[1])
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 120 },
          children: runs(pic[1], { italics: true, size: SIZE - 4 }),
        }),
      );
    continue;
  }
  const img = line.match(/^\[(Снимк[аи]|Схема)[^\]]*\]$/);
  if (img) {
    children.push(
      new Paragraph({ alignment: AlignmentType.CENTER, children: runs(line, { italics: true, color: '808080' }) }),
    );
    continue;
  }
  children.push(para(line));
}

const doc = new Document({
  creator: 'Твоят факултет',
  title: 'Твоят факултет – документация',
  styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
  numbering: {
    config: [
      {
        reference: 'num',
        levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.START }],
      },
    ],
  },
  sections: [
    {
      properties: {
        page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } },
      },
      children,
    },
  ],
});

writeFileSync(output, await Packer.toBuffer(doc));
const words = md
  .replace(/[#|*`-]/g, ' ')
  .split(/\s+/)
  .filter(Boolean).length;
console.log(`${output}: ${words} думи (≈ ${(words / 420).toFixed(1)} стр. текст при TNR 12 / 1.5 реда, без снимките)`);
