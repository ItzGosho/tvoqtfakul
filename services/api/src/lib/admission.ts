/**
 * „Какво ти трябва за прием“ в един формат за всички университети.
 *
 * За България изискванията се извеждат автоматично от формулата за бал (кои ДЗИ, изпити, оценки от
 * дипломата участват). За чужбина същият формат се попълва ръчно (езиков сертификат, документи,
 * такса), затова интерфейсът показва и двата случая с един и същ екран.
 */

export type RequirementKind =
  'dzi' | 'exam' | 'diploma' | 'choice' | 'language' | 'document' | 'interview' | 'portfolio' | 'other';

export interface Requirement {
  kind: RequirementKind;
  title: string;
  detail?: string;
  /** Ключове на оценки, ако изискването е оценка (напр. "DZI:MATH"). */
  keys?: string[];
}

export interface AdmissionStep {
  title: string;
  start: string | null;
  end: string | null;
  url?: string | null;
  /** true, ако датата е от миналата година и е само за ориентир. */
  reference?: boolean;
}

export interface AdmissionInfo {
  country: string;
  /** bg-bal: класиране по бал (формула); other: друга система (напр. чужбина). */
  system: 'bg-bal' | 'other';
  summary: string;
  requirements: Requirement[];
  formula: { text: string; expr: string | null; maxBal: number | null } | null;
  steps: AdmissionStep[];
  tuition: { amount: number | null; currency: string; period: string; note?: string; sourceUrl?: string } | null;
  sourceUrl: string | null;
}

const SUBJECTS: Record<string, string> = {
  BEL: 'български език и литература',
  MATH: 'математика',
  ENG: 'английски език',
  GER: 'немски език',
  FRA: 'френски език',
  ESP: 'испански език',
  ITA: 'италиански език',
  RUS: 'руски език',
  POR: 'португалски език',
  RON: 'румънски език',
  TUR: 'турски език',
  ARA: 'арабски език',
  CHN: 'китайски език',
  JPN: 'японски език',
  KOR: 'корейски език',
  LAT: 'латински език',
  BIO: 'биология',
  CHEM: 'химия',
  PHYS: 'физика',
  HIST: 'история',
  GEO: 'география',
  PHIL: 'философия',
  INF: 'информатика',
  IT: 'информационни технологии',
  ART: 'изобразително изкуство',
  MUS: 'музика',
  ENTREP: 'предприемачество',
  CIVIC: 'гражданско образование',
  PE: 'физическо възпитание и спорт',
  PERSPSY: 'психология и логика',
  SOCPSY: 'психология и логика',
  AVG: 'общ успех',
};

/** Изпитите в университета имат собствени кодове; за непознатите показваме общ текст. */
const EXAMS: Record<string, string> = {
  MATH: 'изпит по математика',
  KSI_MATH: 'изпит по математика',
  MATH_TEST: 'тест по математика',
  BIO: 'изпит по биология',
  KSI_BIO: 'изпит по биология',
  CHEM: 'изпит по химия',
  KSI_CHEM: 'изпит по химия',
  PHYS: 'изпит по физика',
  KSI_PHYS: 'изпит по физика',
  BEL: 'изпит по български език и литература',
  KSI_BG: 'изпит по български език',
  ENG: 'изпит по английски език',
  KSI_ENG: 'изпит по английски език',
  GER: 'изпит по немски език',
  KSI_GER: 'изпит по немски език',
  KSI_FRA: 'изпит по френски език',
  KSI_ESP: 'изпит по испански език',
  GEO: 'изпит по география',
  KSI_GEO_BG: 'изпит по география на България',
  KSI_HIST_BG: 'изпит по история на България',
  KSI_INF: 'изпит по информатика',
  DRAW: 'изпит по рисуване',
  DRAWING: 'изпит по рисуване',
  DRAW_PERSPECTIVE: 'изпит по рисуване, I част (перспектива)',
  DRAW_PLASTIC_MODEL: 'изпит по рисуване, II част (пластичен модел)',
  DRAW_COLOR_COMPOSITION: 'изпит по рисуване, III част (цветна композиция)',
  KSI_ART: 'изпит по изобразително изкуство',
  KSI_MUS: 'изпит по музика',
  MUS_INSTRUMENT: 'изпит по инструмент',
  KSI_PE: 'изпит по физическа подготовка',
  KSI_SPORT: 'конкурсен изпит по документи за постиженията във вида спорт',
  KSI_ACTING_1: 'изпит по актьорско майсторство (I тур)',
  KSI_ACTING_2: 'изпит по актьорско майсторство (II тур)',
  KSI_THEOLOGY: 'изпит по богословие',
  ORAL: 'устен изпит',
  MOTIV: 'мотивационно писмо или събеседване',
  ELECTRONIC_TEST: 'електронен тест',
  IQ_TEST: 'тест за интелигентност (психологично изследване в МВР)',
  MODEL: 'изпит по моделиране',
  BIO_TEST: 'тест по биология',
  PHYS_FIT: 'изпит за физическа годност',
  KSI_OTP: 'изпит по общотехническа подготовка',
  MODELING: 'изпит по моделиране',
  OTP: 'тест по общотехническа подготовка',
  KSI_HIST: 'изпит (тест) по история',
  KSI_CIVIC: 'изпит (тест) по гражданско образование',
  KSI_TECH: 'изпит (тест) по техническа подготовка',
  KSI_TECH_ENTREP: 'изпит (тест) по технологии и предприемачество',
  PORTFOLIO_ART: 'портфолио по рисуване',
  PORTFOLIO_MUS: 'портфолио по музика',
  TOP: 'тест по общообразователна подготовка (ТОП) на НБУ',
  TOP_BEL: 'ТОП, раздел „Български език“',
  TOP_LIT: 'ТОП, раздел „Литература“',
  TOP_HIST: 'ТОП, раздел „История“',
  TOP_MATH: 'ТОП, раздел „Математика“',
  ENG_INTERVIEW: 'изпит на английски (разговор, преразказ и тест)',
  FRA_INTERVIEW: 'събеседване на френски',
  THEATRE_AUDITION: 'специализиран изпит „Театър“',
  SPORT_PRACT: 'практически изпит по вид спорт',
  MUS_ETM: 'практически изпит по музика (електронни технологии в музиката)',
  DANCE_FOLK: 'практически изпит по българска народна хореография',
  DANCE_MODERN: 'практически изпит по съвременна хореография',
  ACTING: 'практически изпит по актьорско майсторство',
  FILM_TV: 'практически изпит по филмово и ТВ операторство, монтаж и режисура',
  FILM_PROD: 'практически изпит по продуцентство',
  EKI_MATH: 'единен кандидатстудентски изпит по математика',
  EKI_PHYS: 'единен кандидатстудентски изпит по физика и астрономия',
  EKI_CHEM: 'единен кандидатстудентски изпит по химия и опазване на околната среда',
  KSI_ECON: 'изпит по икономика (електронен тест)',
  OKIM: 'общ конкурсен изпит по математика',
  EPI: 'единен приемен изпит по математика',
  GEO_TEST: 'тест по география',
  KSI_OEK: 'изпит по обща езикова култура',
  KSI_RUS: 'изпит по руски език',
  KSI_GRAPHICS: 'конкурсен изпит по графика',
  KSI_GRAPHIC_DESIGN: 'конкурсен изпит по графичен дизайн',
  KSI_PAINTING: 'конкурсен изпит по живопис',
  KSI_DRAWING_INTERMEDIA: 'конкурсен изпит по рисуване и интермедия',
  KSI_MURAL: 'конкурсен изпит по стенопис',
  PORTFOLIO_INTERACTIVE: 'портфолио и събеседване',
  PORTFOLIO_SCULPTURE: 'портфолио и събеседване',
  PORTFOLIO_VISUAL: 'портфолио и събеседване',
  PORTFOLIO_ART_PED: 'портфолио и събеседване',
  PORTFOLIO_CHURCH: 'портфолио',
};

/** "DZI:MATH" → „ДЗИ по математика“. */
/** Име на предмет по код: MATH → „математика“. */
export const subjectName = (code: string) => SUBJECTS[code] ?? code;

export function gradeKeyName(key: string): string {
  const [type, code = ''] = key.split(':');
  const subject = SUBJECTS[code] ?? code;
  switch (type) {
    case 'DZI':
      return `ДЗИ по ${subject}`;
    case 'DZI2':
      return `ДЗИ по ${subject} (профилирана подготовка)`;
    case 'DIP':
      return code === 'AVG' ? 'общ успех от дипломата' : `оценка по ${subject} от дипломата`;
    case 'EXAM':
      return EXAMS[code] ?? `кандидатстудентски изпит (${code})`;
    default:
      return key;
  }
}

const kindOf = (key: string): RequirementKind =>
  key.startsWith('EXAM:') ? 'exam' : key.startsWith('DIP:') ? 'diploma' : 'dzi';

/** Групите от `missing` на услугата за бал → изисквания („едно от…“). */
export function requirementsFromGroups(groups: { anyOf: string[] }[]): Requirement[] {
  return groups.map(({ anyOf }) => {
    if (anyOf.length === 1) return { kind: kindOf(anyOf[0]!), title: capitalize(gradeKeyName(anyOf[0]!)), keys: anyOf };
    const kinds = new Set(anyOf.map(kindOf));
    return {
      kind: kinds.size === 1 ? [...kinds][0]! : 'choice',
      title: `Едно от: ${anyOf.map(gradeKeyName).join(', ')}`,
      detail: 'Взема се по-добрата от оценките, които имаш.',
      keys: anyOf,
    };
  });
}

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase('bg') + s.slice(1);

export function bgAdmission(args: {
  programme: { formulaText: string; expr: string | null; maxBal: number | null; source: { url: string } };
  groups: { anyOf: string[] }[];
  steps: AdmissionStep[];
  admissionsUrl: string | null;
}): AdmissionInfo {
  const { programme: p } = args;
  return {
    country: 'BG',
    system: 'bg-bal',
    summary:
      'Класиране по бал. Балът се смята по формулата отдолу; с по-висок бал си по-напред в класирането. ' +
      'Документите и таксата за кандидатстване са в правилника на университета.',
    requirements: [
      ...requirementsFromGroups(args.groups),
      {
        kind: 'document',
        title: 'Диплома за средно образование',
        detail: 'Подробностите (документи, такса, онлайн или на място) са в правилника за прием.',
      },
    ],
    formula: { text: p.formulaText, expr: p.expr, maxBal: p.maxBal },
    steps: args.steps,
    tuition: null,
    sourceUrl: args.admissionsUrl ?? (p.source.url || null),
  };
}
