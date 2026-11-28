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

/** Водещо изречение + останалите като точки. Изречения с „;“ се разделят на подточки. */
export function toPoints(text: string | null | undefined): { lead: string; points: string[] } {
  const all = sentences((text ?? '').trim());
  const [lead = '', ...rest] = all;
  const points = rest.flatMap((s) =>
    s.length > 160 && s.includes(';')
      ? s
          .split(/;\s+/)
          .map((p) => p.trim())
          .filter(Boolean)
      : [s],
  );
  return { lead, points };
}

/** „27 ноември 2026 г.“ + „.“ → без двойна точка. */
export const endSentence = (s: string) => (/[.!?…]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
