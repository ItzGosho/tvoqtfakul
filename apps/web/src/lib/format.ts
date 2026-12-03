export const number = (value: number | null | undefined, digits = 2) =>
  value == null
    ? '—'
    : new Intl.NumberFormat('bg-BG', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
export const date = (value?: string | null) =>
  value && !Number.isNaN(Date.parse(value))
    ? new Intl.DateTimeFormat('bg-BG', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Europe/Sofia',
      }).format(new Date(value))
    : 'Предстои обявяване';
export const subjects: Record<string, string> = {
  BEL: 'БЕЛ',
  MATH: 'Математика',
  ENG: 'Английски език',
  GER: 'Немски език',
  FRA: 'Френски език',
  ESP: 'Испански език',
  ITA: 'Италиански език',
  RUS: 'Руски език',
  BIO: 'Биология',
  CHEM: 'Химия',
  PHYS: 'Физика',
  HIST: 'История',
  GEO: 'География',
  PHIL: 'Философия',
  INF: 'Информатика',
  IT: 'Информационни технологии',
};
export const unis: Record<string, string> = {
  SU: 'Софийски университет',
  UNWE: 'УНСС',
  TUS: 'ТУ – София',
  PU: 'Пловдивски университет',
  MUS: 'МУ – София',
  MUP: 'МУ – Пловдив',
  IUV: 'ИУ – Варна',
  TUV: 'ТУ – Варна',
  MUV: 'МУ – Варна',
  UAZ: 'Университет „Асен Златаров“',
  RU: 'Русенски университет',
  VTU: 'ВТУ',
  TRU: 'Тракийски университет',
  MUPL: 'МУ – Плевен',
  AMVR: 'Академия на МВР',
  SWU: 'ЮЗУ – Благоевград',
  NBU: 'НБУ',
  SA: 'Стопанска академия – Свищов',
  SHU: 'Шуменски университет',
  UACEG: 'УАСГ',
  UCTM: 'ХТМУ',
  LTU: 'Лесотехнически университет',
  AU: 'Аграрен университет',
  UFT: 'УХТ – Пловдив',
  NSA: 'НСА',
};
export function gradeName(key: string) {
  if (key === 'DIP:AVG') return 'Общ успех от дипломата';
  const [type, code = ''] = key.split(':');
  return `${type === 'DIP' ? 'Диплома' : type === 'EXAM' ? 'Кандидатстудентски изпит' : type === 'DZI2' ? 'ДЗИ (профилиран)' : 'ДЗИ'} · ${subjects[code] ?? code}`;
}
export function parseGrade(value: string) {
  const n = Number(value.trim().replace(',', '.'));
  return value.trim() && Number.isFinite(n) && n >= 2 && n <= 6 ? n : null;
}
export function safeUrl(value?: string) {
  return value && /^https?:\/\//i.test(value) ? value : undefined;
}
export const consentText =
  'Съгласен съм учителят ми да вижда обобщена статистика за класа и моето име, само ако някоя от целите ми е в риск (напр. вторият ми ДЗИ не се приема там). Мога да напусна класа по всяко време.';
