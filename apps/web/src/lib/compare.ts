// Списъкът за сравнение: до 3 направления или до 3 специалности. Пази се само в този таб (sessionStorage),
// без вход. Запазването за после става през „Моите цели“ (иска профил).
import { useEffect, useState } from 'react';

export type CompareKind = 'direction' | 'programme';
export interface CompareList {
  kind: CompareKind;
  ids: string[];
}
const KEY = 'tvoqtfakul:compare';
const EVENT = 'tvoqtfakul:compare';
export const MAX_COMPARE = 3;

export function readCompare(): CompareList {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as CompareList | null;
    if (v && (v.kind === 'direction' || v.kind === 'programme') && Array.isArray(v.ids)) return v;
  } catch {
    /* няма sessionStorage */
  }
  return { kind: 'direction', ids: [] };
}

export function writeCompare(list: CompareList) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* само в паметта */
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Добавя/маха елемент. Друг вид (специалност ↔ направление) започва нов списък. */
export function toggleCompare(kind: CompareKind, id: string) {
  const cur = readCompare();
  const ids = cur.kind === kind ? cur.ids : [];
  const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(-MAX_COMPARE);
  writeCompare({ kind, ids: next });
}

export function useCompare(): CompareList {
  const [list, setList] = useState(readCompare);
  useEffect(() => {
    const on = () => setList(readCompare());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return list;
}
