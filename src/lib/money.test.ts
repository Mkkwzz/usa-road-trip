import { describe, expect, it } from 'vitest';
import { balances, checkPay, expectedNet, mondayOf, settle, splitCents, wages, type SharedExpense } from './money';

describe('зарплата', () => {
  it('сверхурочные идут с коэффициентом 1,5 после 40 часов', () => {
    expect(wages(40, 10)).toMatchObject({ overtimeHours: 0, gross: 400 });
    expect(wages(46, 10)).toMatchObject({ regularHours: 40, overtimeHours: 6, regular: 400, overtime: 90, gross: 490 });
    expect(wages(0, 12).gross).toBe(0);
  });

  it('ожидаемая выплата после вычетов', () => {
    expect(expectedNet(400, 10)).toBe(360);
  });

  it('замечает недоплату, но не придирается к мелочи', () => {
    expect(checkPay(360, 300)).toMatchObject({ state: 'low', diff: -60 });
    expect(checkPay(360, 358).state).toBe('ok');
    expect(checkPay(360, 420).state).toBe('high');
    expect(checkPay(360, null).state).toBe('unknown');
  });

  it('находит понедельник недели', () => {
    expect(mondayOf('2027-06-09')).toBe('2027-06-07'); // среда
    expect(mondayOf('2027-06-07')).toBe('2027-06-07');
    expect(mondayOf('2027-06-13')).toBe('2027-06-07'); // воскресенье
  });
});

describe('общие расходы', () => {
  it('делит копейки без потерь', () => {
    expect(splitCents(1000, 3)).toEqual([334, 333, 333]);
    expect(splitCents(1000, 3).reduce((a, b) => a + b, 0)).toBe(1000);
    expect(splitCents(5, 0)).toEqual([]);
  });

  const people = ['Аня', 'Боря', 'Вика'];
  const expenses: SharedExpense[] = [
    { id: '1', payer: 'Аня', cents: 9000, shares: people, note: 'бензин', date: '2027-09-03' },
    { id: '2', payer: 'Боря', cents: 3000, shares: ['Боря', 'Вика'], note: 'обед', date: '2027-09-03' },
  ];

  it('считает баланс и сумма балансов равна нулю', () => {
    const b = balances(people, expenses);
    expect(b).toEqual({ Аня: 6000, Боря: -3000 + 3000 - 1500 + 0, Вика: -3000 - 1500 });
    expect(Object.values(b).reduce((a, c) => a + c, 0)).toBe(0);
  });

  it('предлагает минимальные переводы', () => {
    const transfers = settle(balances(people, expenses));
    expect(transfers).toEqual([
      { from: 'Вика', to: 'Аня', cents: 4500 },
      { from: 'Боря', to: 'Аня', cents: 1500 },
    ]);
  });

  it('игнорирует траты с неизвестным плательщиком и пустым списком', () => {
    const odd: SharedExpense[] = [{ id: '3', payer: 'Гена', cents: 100, shares: people, note: '', date: '' }, { id: '4', payer: 'Аня', cents: 100, shares: [], note: '', date: '' }];
    expect(settle(balances(people, odd))).toEqual([]);
  });
});
