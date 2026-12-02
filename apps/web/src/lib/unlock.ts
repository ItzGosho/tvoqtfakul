// „Кои оценки отключват най-много“: обобщение на липсващите оценки (`missing` от bal) за специалностите,
// за които още не може да се сметне бал. Смята се само от данните, които калкулаторът вече има.

export interface MissingGroup {
  anyOf: string[];
}

export interface UnlockOption {
  /** Ключ на опцията: оценката („DZI:MATH“) или комбинацията от групи. */
  id: string;
  /** Групите, които формата за оценки трябва да попълни (по една оценка от група). */
  groups: MissingGroup[];
  /** Специалностите, за които балът ще се сметне, щом се въведат тези оценки. */
  ids: string[];
}

/**
 * Въведената оценка `have` покрива изискването `need`. Огледално на `lookup` в bal (services/bal/src/dsl/evaluate.ts):
 * изискване за ДЗИ на профилирано ниво (DZI2:X) се покрива и от ДЗИ по същия предмет (DZI:X).
 */
export function covers(have: string, need: string) {
  return have === need || (need.startsWith('DZI2:') && have === `DZI:${need.slice(5)}`);
}

/** Еднаквите групи (един предмет два пъти във формулата) се броят веднъж. */
const distinct = (groups: MissingGroup[]) => [
  ...new Map(groups.map((g) => [[...g.anyOf].sort().join('|'), g] as const)).entries(),
];

/**
 * Опциите, подредени по това колко специалности отключват:
 * - една оценка, която сама стига за всички липсващи групи на специалността (напр. ДЗИ по математика);
 * - иначе точната комбинация от групи, която специалността иска (напр. изпит по биология и изпит по химия).
 * Една специалност може да е в няколко опции с по една оценка (когато приема алтернативи).
 */
export function unlockOptions(
  rows: { programme: { id: string } | null; missing?: MissingGroup[] }[],
  /** Оценките, които човекът вече е въвел: не ги предлагаме отново (напр. ДЗИ по БЕЛ при формула, която иска
   *  отделно ДЗИ по профилирана подготовка по БЕЛ). */
  have: Iterable<string> = [],
) {
  const entered = new Set(have);
  const needing = rows.filter((r) => r.programme && r.missing?.length) as {
    programme: { id: string };
    missing: MissingGroup[];
  }[];
  const candidates = new Set(needing.flatMap((r) => r.missing.flatMap((g) => g.anyOf)));
  for (const key of [...candidates]) if (key.startsWith('DZI2:')) candidates.add(`DZI:${key.slice(5)}`);
  for (const key of entered) candidates.delete(key);
  const singles: UnlockOption[] = [];
  const covered = new Set<string>();
  for (const key of candidates) {
    const ids = needing
      .filter((r) => r.missing.every((g) => g.anyOf.some((need) => covers(key, need))))
      .map((r) => r.programme.id);
    if (!ids.length) continue;
    ids.forEach((id) => covered.add(id));
    singles.push({ id: key, groups: [{ anyOf: [key] }], ids });
  }
  // ДЗИ по предмета отключва всичко, което отключва и профилираният ДЗИ: без два реда за едно и също.
  const shown = singles.filter(
    (o) => !(o.id.startsWith('DZI2:') && singles.some((s) => s.id === `DZI:${o.id.slice(5)}`)),
  );
  const combos = new Map<string, UnlockOption>();
  for (const r of needing) {
    if (covered.has(r.programme.id)) continue;
    const groups = distinct(r.missing).sort(([a], [b]) => a.localeCompare(b));
    const id = groups.map(([key]) => key).join('+');
    const option = combos.get(id) ?? { id, groups: groups.map(([, g]) => g), ids: [] };
    combos.set(id, option);
  }
  // Комбинацията отключва и всяка друга специалност, чиито липсващи групи се покриват от нея (каквато и оценка
  // от групата да се въведе), не само тези, които искат точно нея.
  for (const option of combos.values()) {
    const sure = (g: MissingGroup) =>
      option.groups.some((cg) => cg.anyOf.every((key) => g.anyOf.some((need) => covers(key, need))));
    option.ids = needing.filter((r) => r.missing.every(sure)).map((r) => r.programme.id);
  }
  return [...shown, ...combos.values()].sort((a, b) => b.ids.length - a.ids.length || a.id.localeCompare(b.id));
}
