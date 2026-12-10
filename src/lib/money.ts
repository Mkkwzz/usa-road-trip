// Расчёты по зарплате и расходам. Все суммы в долларах, внутри расходов группы — в центах.

export const OVERTIME_AFTER = 40;
export const OVERTIME_RATE = 1.5;

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Оплата по ставке: часы сверх 40 в неделю по федеральному правилу FLSA идут с коэффициентом 1,5. */
export function wages(hours: number, rate: number) {
  const regularHours = Math.min(hours, OVERTIME_AFTER);
  const overtimeHours = Math.max(0, hours - OVERTIME_AFTER);
  const regular = regularHours * rate;
  const overtime = overtimeHours * rate * OVERTIME_RATE;
  return { regularHours, overtimeHours, regular: round2(regular), overtime: round2(overtime), gross: round2(regular + overtime) };
}

export const expectedNet = (gross: number, taxPercent: number) => round2(gross * (1 - taxPercent / 100));

export type PayCheckState = 'unknown' | 'ok' | 'low' | 'high';

/** Сравнение ожидаемой выплаты с фактической. Порог в 5% и 5 долларов отсекает мелкие округления. */
export function checkPay(expected: number, actual: number | null) {
  if (actual === null || expected <= 0) return { state: 'unknown' as PayCheckState, diff: 0, percent: 0 };
  const diff = round2(actual - expected);
  const percent = Math.round((diff / expected) * 100);
  const state: PayCheckState = Math.abs(diff) < 5 || Math.abs(percent) < 5 ? 'ok' : diff < 0 ? 'low' : 'high';
  return { state, diff, percent };
}

/** Понедельник недели, в которую попадает дата, в формате ГГГГ-ММ-ДД. */
export function mondayOf(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const shift = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - shift);
  return d.toISOString().slice(0, 10);
}

// Расходы группы -----------------------------------------------------------------------

export interface SharedExpense {
  id: string;
  payer: string;
  cents: number;
  shares: string[]; // кто делит эту трату
  note: string;
  date: string;
}

/** Делит сумму поровну в центах; остаток уходит первым участникам. */
export function splitCents(total: number, count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(total / count);
  const extra = total - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < extra ? 1 : 0));
}

/** Баланс каждого: плюс — ему должны, минус — он должен. */
export function balances(people: string[], expenses: SharedExpense[]): Record<string, number> {
  const result: Record<string, number> = Object.fromEntries(people.map((p) => [p, 0]));
  for (const e of expenses) {
    const who = e.shares.filter((p) => p in result);
    if (!(e.payer in result) || who.length === 0) continue;
    result[e.payer] += e.cents;
    splitCents(e.cents, who.length).forEach((part, i) => (result[who[i]] -= part));
  }
  return result;
}

/** Минимальный набор переводов, который гасит все долги. */
export function settle(balance: Record<string, number>): { from: string; to: string; cents: number }[] {
  const debtors = Object.entries(balance).filter(([, v]) => v < 0).map(([name, v]) => ({ name, left: -v })).sort((a, b) => b.left - a.left);
  const creditors = Object.entries(balance).filter(([, v]) => v > 0).map(([name, v]) => ({ name, left: v })).sort((a, b) => b.left - a.left);
  const transfers: { from: string; to: string; cents: number }[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const cents = Math.min(debtors[i].left, creditors[j].left);
    if (cents > 0) transfers.push({ from: debtors[i].name, to: creditors[j].name, cents });
    debtors[i].left -= cents;
    creditors[j].left -= cents;
    if (debtors[i].left === 0) i++;
    if (creditors[j].left === 0) j++;
  }
  return transfers;
}

export const dollars = (cents: number) => `$${(cents / 100).toLocaleString('ru', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
