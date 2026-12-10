import { describe, expect, it } from 'vitest';
import { addDays, dayDiff, dueDate, FAQ, STEPS } from './data';

describe('справочник WT', () => {
  it('у шагов уникальные id, а у проверенных есть источник', () => {
    expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length);
    for (const s of STEPS) if (s.verified) expect(s.source?.url, s.id).toMatch(/^https:\/\/(www\.)?(ice|irs|ssa|travel\.state|ecfr|secure\.ssa)/);
    for (const f of FAQ) if (f.verified) expect(f.source?.url, f.q).toMatch(/^https:\/\//);
  });

  it('считает сроки от введённых дат и не падает без них', () => {
    const dates = { departure: '2027-05-20', start: '2027-06-01', end: '2027-08-30' };
    const sevis = STEPS.find((s) => s.id === 'sevis')!;
    expect(dueDate(sevis, dates)).toBe('2027-03-06');
    expect(dueDate(sevis, { departure: '', start: '', end: '' })).toBeNull();
    expect(dueDate(STEPS.find((s) => s.id === 'leave')!, dates)).toBe('2027-09-29');
  });

  it('работает с переходом месяцев и годов', () => {
    expect(addDays('2027-12-30', 5)).toBe('2028-01-04');
    expect(dayDiff('2027-03-01', '2027-02-01')).toBe(28);
  });
});
