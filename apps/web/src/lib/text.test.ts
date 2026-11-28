import { describe, expect, it } from 'vitest';
import { endSentence, sentences, toPoints } from './text';

describe('текст → точки', () => {
  it('не реже след съкращения', () => {
    expect(sentences('Съвет (ул. „Цар Асен“ 24, стая 104). Стол има, напр. в „Чайка“. Край.')).toEqual([
      'Съвет (ул. „Цар Асен“ 24, стая 104).',
      'Стол има, напр. в „Чайка“.',
      'Край.',
    ]);
  });
  it('водещо изречение + точки; дълго изречение с „;“ става подточки', () => {
    const long = `Наем: ${'дълъг текст '.repeat(10)}; 51 € за редовна форма; 92 € за платено обучение.`;
    const r = toPoints(`Общежития: има. ${long} Плаща се до 15-о число.`);
    expect(r.lead).toBe('Общежития: има.');
    expect(r.points).toHaveLength(4);
    expect(r.points.at(-1)).toBe('Плаща се до 15-о число.');
  });
  it('празен текст', () => {
    expect(toPoints(undefined)).toEqual({ lead: '', points: [] });
  });
  it('без двойна точка след „г.“', () => {
    expect(endSentence('Проверено на 27 ноември 2026 г.')).toBe('Проверено на 27 ноември 2026 г.');
    expect(endSentence('Само факти')).toBe('Само факти.');
  });
});
