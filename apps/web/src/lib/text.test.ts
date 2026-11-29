import { describe, expect, it } from 'vitest';
import { endSentence, sentences, toPoints, upperFirst } from './text';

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
  it('редовете „- …“ са точки, а дълго водещо изречение се реже до „;“', () => {
    expect(toPoints('Стипендии:\n- за успех: 127 €;\n- социални: 100 €.')).toEqual({
      lead: 'Стипендии:',
      points: ['за успех: 127 €;', 'социални: 100 €.'],
    });
    const r = toPoints(`Център за студенти ${'с увреждания '.repeat(15)}; дигитална колекция. Край.`);
    expect(r.lead.endsWith('увреждания')).toBe(true);
    expect(r.points).toEqual(['дигитална колекция.', 'Край.']);
    const paren = toPoints(
      `Около 218 университета (${'по кодовете им '.repeat(12)}; може да се различава); в 28 държави.`,
    );
    expect(paren.lead.endsWith('различава)')).toBe(true);
    expect(paren.points).toEqual(['в 28 държави.']);
    expect(upperFirst('култура')).toBe('Култура');
  });
  it('празен текст', () => {
    expect(toPoints(undefined)).toEqual({ lead: '', points: [] });
  });
  it('без двойна точка след „г.“', () => {
    expect(endSentence('Проверено на 27 ноември 2026 г.')).toBe('Проверено на 27 ноември 2026 г.');
    expect(endSentence('Само факти')).toBe('Само факти.');
  });
});
