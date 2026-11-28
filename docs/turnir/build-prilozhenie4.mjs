// Декларация по Приложение 4 от регламента на турнира „Джон Атанасов“ 2026, попълнена за „Твоят факултет“.
// Празните места ([…]) се попълват на ръка; подписът е на ръка.
//   node docs/turnir/build-prilozhenie4.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AlignmentType, Document, Packer, Paragraph, TextRun } from 'docx';

const here = dirname(fileURLToPath(import.meta.url));
const FONT = 'Times New Roman';
const t = (text, o = {}) => new TextRun({ text, font: FONT, size: 24, ...o });
const p = (children, o = {}) =>
  new Paragraph({
    children: Array.isArray(children) ? children : [t(children)],
    spacing: { after: 120, line: 300 },
    ...o,
  });
const center = (text, o = {}) => p([t(text, o)], { alignment: AlignmentType.CENTER });
const box = (checked, text) => p([t(checked ? '☑ ' : '☐ '), t(text)], { indent: { left: 360 } });
const BLANK = '……………………………………';

const doc = new Document({
  sections: [
    {
      properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
      children: [
        p([t('Приложение 4', { italics: true })], { alignment: AlignmentType.RIGHT }),
        center('ДЕКЛАРАЦИЯ', { bold: true, size: 28 }),
        center('за участие'),
        center('в Националния есенен турнир'),
        center('по информационни технологии „Джон Атанасов“'),
        center('София, 4 – 6 декември 2026 г.'),
        p(''),
        p([t(`Долуподписаният ${BLANK}${BLANK}, ученик в ……… клас,`)]),
        p([t(`учащ в ${BLANK}${BLANK}, гр. ${BLANK},`)]),
        p([
          t('заявявам, че при разработката на проект '),
          t('„Твоят факултет“', { bold: true }),
          t(', с който участвам в Националния есенен турнир по ИТ, съм:'),
        ]),
        p([t('Използвал следните лицензирани средства за разработка:', { bold: true })]),
        box(
          true,
          'Node.js, TypeScript, React, Vite, Fastify, Drizzle ORM, PostgreSQL, Docker, Caddy – свободен софтуер (лицензи MIT, Apache 2.0, PostgreSQL License)',
        ),
        box(
          true,
          'AI асистенти: Claude Code (Anthropic) за част от кода и документацията; Astra за дизайна. Claude API (Anthropic) за AI интервюто и помощника „Попитай“ в приложението – по условията на доставчика',
        ),
        p([t('Trial версии на програмните продукти:', { bold: true })]),
        box(false, 'няма'),
        box(true, 'Програмният код е мое дело, написан с помощта на посочените AI асистенти'),
        p(''),
        p([t('Ресурсите, които съм използвал, са:', { bold: true })]),
        box(true, 'лично мои: идеята, структурата на данните, текстовете, проверката на формулите и данните'),
        box(false, 'предоставени от техните автори с разрешение …………………………………'),
        box(
          true,
          'свободно разпространяващи се: шрифт Inter (SIL OFL 1.1); библиотеки с отворен код (MIT, Apache 2.0, MPL 2.0); публично обявени данни от сайтовете на университетите, МОН и НСИ, всяко с посочен източник',
        ),
        p(''),
        p(
          'Според регламента на турнира по ИТ предоставям съгласно Общото право на обществено ползване ГНУ (GNU General Public License – GNU GPL) безвъзмездно за използване създадения от мен продукт в системата на образованието в Република България.',
          { alignment: AlignmentType.JUSTIFIED },
        ),
        p(''),
        p([t('Дата: ……………………\t\t\t\tДекларатор: ……………………………')]),
      ],
    },
  ],
});
const out = join(here, 'Prilozhenie-4-deklaraciya.docx');
writeFileSync(out, await Packer.toBuffer(doc));
console.log(out);
