/**
 * „Открий посока“: кратък тест с бутони (8 въпроса), без вход и без AI. За около минута дава професионални
 * направления с обяснение защо и предпочитанията (град, общежитие, работа), от които се подреждат университетите.
 * AI интервюто остава като по-подробен разговор по желание.
 *
 * Логиката е проста и обяснима: всеки отговор дава точки на няколко направления; взимаме най-силните.
 */
import type { Preferences } from '../db/schema.js';
import { subjectName } from './admission.js';
import { profileByCode } from './profiles.js';

interface Option {
  id: string;
  label: string;
  /** Направления по ПМС 125/2002 и колко точки дава изборът на всяко. */
  directions?: [code: string, points: number][];
  /**
   * Кои специалности в тези направления са точно за този избор. Напр. „Английски език“ и „БЕЛ“ водят към
   * Филология, но първият иска английска, а вторият българска филология; другите остават под тях.
   */
  focus?: { codes: string[]; label: string; test: (programme: string) => boolean };
}

export interface Question {
  id: 'interests' | 'subjects' | 'workStyle' | 'practice' | 'studyYears' | 'cities' | 'needsDorm' | 'workWhileStudying';
  title: string;
  hint?: string;
  /** multi = няколко отговора (до max); single = един. */
  type: 'multi' | 'single';
  max?: number;
  optional: boolean;
  options: Option[];
}

const interest = (id: string, label: string, codes: string[]): Option => ({
  id,
  label,
  directions: codes.map((c, i) => [c, 3 - i * 0.5]),
});
const subject = (code: string, codes: string[], focus?: Option['focus']): Option => ({
  id: code,
  label: subjectName(code).replace(/^./, (c) => c.toLocaleUpperCase('bg')),
  directions: codes.map((c) => [c, 1.5]),
  ...(focus && { focus }),
});
/** „(на английски език)“ е езикът на обучение, не това, което се учи (напр. „Африканистика (на английски език)“). */
const studies = (re: RegExp) => (name: string) => re.test(name.replace(/\(на [а-я]+ език\)/giu, ''));
const style = (id: string, label: string, codes: string[]): Option => ({
  id,
  label,
  directions: codes.map((c) => [c, 1]),
});
const yesNo: Option[] = [
  { id: 'yes', label: 'Да' },
  { id: 'no', label: 'Не' },
  { id: 'unknown', label: 'Още не знам' },
];

export const QUESTIONS: Question[] = [
  {
    id: 'interests',
    title: 'Кое от тези ти е интересно?',
    hint: 'Избери до 3.',
    type: 'multi',
    max: 3,
    optional: false,
    options: [
      interest('tech', 'Програмиране и компютри', ['4.6', '5.3']),
      interest('math', 'Математика и логически задачи', ['4.5', '4.6', '3.8']),
      interest('business', 'Бизнес, пари и предприемачество', ['3.8', '3.7']),
      interest('law', 'Закони и справедливост', ['3.6', '3.3']),
      interest('security', 'Полиция, сигурност и отбрана', ['9.1', '9.2']),
      interest('society', 'Политика и общество', ['3.3', '3.1']),
      interest('medicine', 'Медицина и здраве', ['7.1', '7.5', '7.3']),
      interest('nature', 'Природа, биология и екология', ['4.3', '4.4', '6.1', '6.4']),
      interest('farming', 'Земеделие, гори и храни', ['6.1', '6.5', '5.12', '6.2', '6.3']),
      interest('chemistry', 'Химия и опити в лаборатория', ['4.2', '7.3', '5.10']),
      interest('physics', 'Физика и космос', ['4.1', '5.2']),
      interest('engineering', 'Техника, машини и роботи', ['5.1', '5.2', '5.3', '5.7']),
      interest('energy', 'Енергетика и транспорт', ['5.4', '5.5']),
      interest('art', 'Изкуство и дизайн', ['8.2', '1.3']),
      interest('music', 'Музика, театър и кино', ['8.3', '8.4']),
      interest('writing', 'Писане, книги и езици', ['2.1', '3.5']),
      interest('history', 'История и философия', ['2.2', '2.3']),
      interest('people', 'Психология и помагане на хората', ['3.2', '3.4']),
      interest('teaching', 'Работа с деца и преподаване', ['1.2', '1.3']),
      interest('media', 'Медии и комуникация', ['3.5', '2.1']),
      interest('tourism', 'Туризъм и пътувания', ['3.9', '4.4']),
      interest('sport', 'Спорт', ['7.6', '1.3', '7.4']),
    ],
  },
  {
    id: 'subjects',
    title: 'В кои предмети си най-силен?',
    hint: 'Избери до 3. Може и да пропуснеш.',
    type: 'multi',
    max: 3,
    optional: true,
    options: [
      subject('MATH', ['4.5', '4.6', '3.8', '5.3']),
      subject('BEL', ['2.1', '3.6', '3.5'], {
        codes: ['2.1'],
        label: 'български език и литература',
        test: studies(/българ/iu),
      }),
      subject('ENG', ['2.1', '3.8'], { codes: ['2.1'], label: 'английски език', test: studies(/англ/iu) }),
      subject('BIO', ['7.1', '4.3']),
      subject('CHEM', ['4.2', '7.3']),
      subject('PHYS', ['4.1', '5.2']),
      subject('HIST', ['2.2', '3.6']),
      subject('GEO', ['4.4', '3.9']),
      subject('IT', ['4.6', '5.3']),
      subject('PHIL', ['2.3', '3.2']),
    ],
  },
  {
    id: 'workStyle',
    title: 'С какво би искал да работиш всеки ден?',
    hint: 'Избери до 3. Може и да пропуснеш.',
    type: 'multi',
    max: 3,
    optional: true,
    options: [
      style('people', 'С хора', ['3.4', '3.2', '1.3', '7.5']),
      style('tech', 'С техника и компютри', ['5.3', '4.6', '5.2']),
      style('data', 'С числа и данни', ['4.5', '3.8', '4.6']),
      style('words', 'С текстове и идеи', ['2.1', '3.5', '3.6']),
      style('create', 'С изкуство и дизайн', ['8.2', '8.3']),
      style('outdoor', 'Навън, сред природата', ['6.1', '4.3', '4.4']),
    ],
  },
  {
    id: 'practice',
    title: 'Повече практика или повече теория?',
    hint: 'Практика = лаборатории, проекти, стаж. Теория = четене, анализ, идеи.',
    type: 'single',
    optional: true,
    options: [
      style('practice', 'Повече практика', ['5.1', '5.2', '5.3', '5.5', '7.5', '6.1', '8.2']),
      style('theory', 'Повече теория', ['4.1', '4.5', '2.3', '2.2', '3.1', '3.6']),
      { id: 'both', label: 'И двете по равно' },
    ],
  },
  {
    id: 'studyYears',
    title: 'Колко години си готов да учиш?',
    hint: 'Бакалавърът обикновено е 4 години. Медицина, право и фармация са 5–6 години без бакалавър.',
    type: 'single',
    optional: true,
    options: [
      { id: '4', label: 'До 4 години' },
      { id: '5', label: 'До 5 години' },
      { id: '6', label: '6 и повече, ако си струва' },
      { id: 'unknown', label: 'Още не знам' },
    ],
  },
  {
    id: 'cities',
    title: 'Къде би учил?',
    hint: 'Избери до 3. Ако не отбележиш нищо, значи „без значение“.',
    type: 'multi',
    max: 3,
    optional: true,
    options: [
      { id: 'sofia', label: 'София' },
      { id: 'plovdiv', label: 'Пловдив' },
      { id: 'varna', label: 'Варна' },
      { id: 'burgas', label: 'Бургас' },
      { id: 'ruse', label: 'Русе' },
      { id: 'stara-zagora', label: 'Стара Загора' },
      { id: 'pleven', label: 'Плевен' },
      { id: 'veliko-tarnovo', label: 'Велико Търново' },
      { id: 'blagoevgrad', label: 'Благоевград' },
      { id: 'shumen', label: 'Шумен' },
      { id: 'svishtov', label: 'Свищов' },
    ],
  },
  {
    id: 'needsDorm',
    title: 'Ще ти трябва ли общежитие?',
    type: 'single',
    optional: true,
    options: yesNo,
  },
  {
    id: 'workWhileStudying',
    title: 'Искаш ли да работиш, докато учиш?',
    type: 'single',
    optional: true,
    options: yesNo,
  },
];

export interface Answers {
  interests: string[];
  subjects?: string[];
  /** До 3 отговора; един низ се приема заради стари запазени отговори. */
  workStyle?: string[] | string | null;
  cities?: string[];
  needsDorm?: 'yes' | 'no' | 'unknown' | null;
  workWhileStudying?: 'yes' | 'no' | 'unknown' | null;
  practice?: 'practice' | 'theory' | 'both' | null;
  studyYears?: '4' | '5' | '6' | 'unknown' | null;
}

const question = (id: Question['id']) => QUESTIONS.find((q) => q.id === id)!;
const optionIds = (id: Question['id']) => question(id).options.map((o) => o.id);

/** JSON схема на отговорите; позволява само известните id-та. */
export const answersSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['interests'],
  properties: {
    interests: { type: 'array', items: { enum: optionIds('interests') }, minItems: 1, maxItems: 3, uniqueItems: true },
    subjects: { type: 'array', items: { enum: optionIds('subjects') }, maxItems: 3, uniqueItems: true },
    workStyle: {
      anyOf: [
        { type: 'array', items: { enum: optionIds('workStyle') }, maxItems: 3, uniqueItems: true },
        { enum: [...optionIds('workStyle'), null] },
      ],
    },
    cities: { type: 'array', items: { enum: optionIds('cities') }, maxItems: 3, uniqueItems: true },
    needsDorm: { enum: ['yes', 'no', 'unknown', null] },
    workWhileStudying: { enum: ['yes', 'no', 'unknown', null] },
    practice: { enum: [...optionIds('practice'), null] },
    studyYears: { enum: [...optionIds('studyYears'), null] },
  },
} as const;

const yesNoValue = (v: Answers['needsDorm']) => (v === 'yes' ? true : v === 'no' ? false : null);

export function preferencesFrom(a: Answers): Preferences {
  return {
    cities: a.cities ?? [],
    needsDorm: yesNoValue(a.needsDorm),
    workWhileStudying: yesNoValue(a.workWhileStudying),
    abroad: null,
  };
}

/** Изборите от теста, които искат точно определени специалности в направлението `code` (виж `Option.focus`). */
export function focusFor(a: Answers, code: string): NonNullable<Option['focus']>[] {
  const chosen = [
    ...a.interests.map((id) => question('interests').options.find((o) => o.id === id)),
    ...(a.subjects ?? []).map((id) => question('subjects').options.find((o) => o.id === id)),
  ];
  return chosen.flatMap((o) => (o?.focus && o.focus.codes.includes(code) ? [o.focus] : []));
}

export interface ScoredDirection {
  code: string;
  score: number;
  why: string;
  /** Напр. „Учи се поне 6 години, а ти избра до 4.“ */
  warning: string | null;
}

/**
 * Точки за всяко направление. `available` са направленията, в които има специалности в нашите университети:
 * препоръчваме само тях, за да може след теста веднага да се покажат специалности.
 */
export function scoreDirections(a: Answers, available: Set<string>, limit = 4): ScoredDirection[] {
  const pts = new Map<string, { score: number; because: string[] }>();
  const add = (qid: Question['id'], ids: string[], because: (o: Option) => string) => {
    for (const id of ids) {
      const o = question(qid).options.find((x) => x.id === id);
      if (!o?.directions) continue;
      for (const [code, n] of o.directions) {
        const cur = pts.get(code) ?? { score: 0, because: [] };
        cur.score += n;
        const text = because(o);
        if (!cur.because.includes(text)) cur.because.push(text);
        pts.set(code, cur);
      }
    }
  };
  add('interests', a.interests, (o) => `те интересува „${o.label.toLocaleLowerCase('bg')}“`);
  add('subjects', a.subjects ?? [], (o) => `силен си по ${o.label.toLocaleLowerCase('bg')}`);
  const workStyle = Array.isArray(a.workStyle) ? a.workStyle : a.workStyle ? [a.workStyle] : [];
  add('workStyle', workStyle, (o) => `искаш да работиш ${o.label.toLocaleLowerCase('bg')}`);
  if (a.practice && a.practice !== 'both')
    add('practice', [a.practice], (o) => `предпочиташ ${o.label.toLocaleLowerCase('bg').replace('повече ', '')}`);

  // Продължителност от профила на направлението (Наредби за ЕДИ, учебни планове): по-дългите се свалят надолу.
  const maxYears = a.studyYears && a.studyYears !== 'unknown' ? Number(a.studyYears) : null;
  const warnings = new Map<string, string>();
  if (maxYears)
    for (const [code, cur] of pts) {
      const y = profileByCode(code)?.years;
      const min = y?.integratedMaster ?? y?.bachelor ?? null;
      if (min && min > maxYears) {
        cur.score -= 3;
        warnings.set(code, `Учи се поне ${min} години, а ти избра до ${maxYears}.`);
      }
    }

  // Препоръчваме само направления, в които имаме специалности (за другите има каталог).
  return [...pts.entries()]
    .filter(([code]) => available.has(code))
    .sort(([, a1], [, b1]) => b1.score - a1.score)
    .slice(0, limit)
    .map(([code, { score, because }]) => ({
      code,
      score: Math.round(score * 10) / 10,
      why: `Защото ${because.slice(0, 2).join(' и ')}.`,
      warning: warnings.get(code) ?? null,
    }));
}
