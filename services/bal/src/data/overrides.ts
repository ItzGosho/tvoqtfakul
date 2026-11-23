/**
 * Промени от админ панела. Пазят се отделно от изходните данни (`data/formulas`),
 * за да се вижда кое е от официалния източник и кое е редактирано, и за да оцелеят
 * при обновяване на кода. В продукция файлът е в Docker volume.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { maxPossible, parse } from '../dsl/index.js';
import type { Catalog, MinRow } from './catalog.js';

export interface FormulaOverride {
  expr: string;
  maxBal: number;
  year?: number;
  sourceUrl?: string;
  sourceNote?: string;
  notes?: string;
  updatedAt: string;
}

export interface MinimumOverride extends MinRow {
  programmeId: string;
}

export interface Overrides {
  formulas: Record<string, FormulaOverride>;
  minimums: MinimumOverride[];
}

export const emptyOverrides = (): Overrides => ({ formulas: {}, minimums: [] });

export function readOverrides(file: string | undefined): Overrides {
  if (!file || !existsSync(file)) return emptyOverrides();
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<Overrides>;
  return { formulas: raw.formulas ?? {}, minimums: raw.minimums ?? [] };
}

/** Атомичен запис: временен файл + rename, за да не остане полузаписан JSON при срив. */
export function writeOverrides(file: string, o: Overrides): void {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(o, null, 2));
  renameSync(tmp, file);
}

/** Прилага промените върху зареден каталог (на място). */
export function applyOverrides(catalog: Catalog, o: Overrides): void {
  for (const [id, f] of Object.entries(o.formulas)) {
    const p = catalog.byId.get(id);
    if (!p) continue;
    const ast = parse(f.expr); // валидирано при запис; ако е счупено ръчно, гърми при старт (по-добре от тихо)
    p.expr = f.expr;
    p.ast = ast;
    p.parseError = null;
    p.maxBal = f.maxBal;
    p.computedMax = maxPossible(ast);
    if (f.year !== undefined) p.year = f.year;
    if (f.sourceUrl) p.sourceUrl = f.sourceUrl;
    if (f.sourceNote !== undefined) p.sourceNote = f.sourceNote;
    if (f.notes !== undefined) p.notes = f.notes;
  }
  for (const m of o.minimums) {
    const p = catalog.byId.get(m.programmeId);
    if (!p) continue;
    const { programmeId: _id, ...row } = m;
    p.minimums.push(row);
  }
}
