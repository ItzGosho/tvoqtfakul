/**
 * Дългите описания от данните (общежития, студентски живот, такси…) са абзаци с по 4–8 изречения.
 * За четене на телефон ги показваме като водещо изречение + точки. Същите правила като в
 * services/api/src/ai/assistant.ts: не режем след „ул.“, „г.“, „напр.“ и т.н.
 */
const ABBR = /(?:^|[\s(„])(?:ул|бул|кв|гр|г|напр|стр|проф|доц|св|вкл|бл|ет|чл|ал|т\.е|т\.нар|им|сп|мин|макс|№)$/iu;

export function sentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (const m of text.matchAll(/[.!?]+\s+(?=[„"(А-ЯA-Z0-9])/gu)) {
    const end = m.index + m[0].length;
    if (!m[0].startsWith('..') && ABBR.test(text.slice(start, m.index))) continue;
    out.push(text.slice(start, end).trim());
    start = end;
  }
  if (start < text.length) out.push(text.slice(start).trim());
  return out.filter(Boolean);
}

/** Първата „;“ извън скоби (иначе водещото изречение остава с незатворена скоба). */
function firstTopLevelSemicolon(s: string): number {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === ';' && depth === 0) return i;
  }
  return -1;
}

/**
 * Водещо изречение + останалите като точки. Изречения с „;“ се разделят на подточки; редове „- …“
 * в източника са точки; твърде дълго водещо изречение с „;“ остава само до първата „;“.
 */
export function toPoints(text: string | null | undefined): { lead: string; points: string[] } {
  const [body = '', ...listed] = (text ?? '').trim().split(/\n\s*-\s+/u);
  const all = sentences(body.trim());
  let [lead = '', ...rest] = all;
  const cut = lead.length > 200 ? firstTopLevelSemicolon(lead) : -1;
  if (cut > 0) {
    rest = [lead.slice(cut + 1).trim(), ...rest];
    lead = lead.slice(0, cut).trim();
  }
  const points = rest.flatMap((s) =>
    s.length > 160 && s.includes(';')
      ? s
          .split(/;\s+/)
          .map((p) => p.trim())
          .filter(Boolean)
      : [s],
  );
  return { lead, points: [...points, ...listed.map((p) => p.trim()).filter(Boolean)] };
}

/** „култура“ → „Култура“ (етикетите в данните понякога са с малка буква). */
export const upperFirst = (s: string) => s.charAt(0).toLocaleUpperCase('bg-BG') + s.slice(1);

/** „27 ноември 2026 г.“ + „.“ → без двойна точка. */
export const endSentence = (s: string) => (/[.!?…]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
/** Брой с дума: „1 ученик“, „5 ученици“. */
export const count = (n: number, one: string, many: string) => `${n.toLocaleString('bg-BG')} ${n === 1 ? one : many}`;
