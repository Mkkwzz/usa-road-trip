import { useMemo, useState, type FormEvent } from 'react';
import { checkPay, expectedNet, mondayOf, round2, wages } from '../lib/money';
import { CATEGORIES, useWt, type Week } from '../wt/store';

const usd = (n: number) => `$${n.toLocaleString('ru', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const weekLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('ru', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const number = (value: string) => (value === '' ? 0 : Math.max(0, Number(value.replace(',', '.')) || 0));

export function WtMoney() {
  const { weeks, spends, taxPercent, goal, set, upsertWeek, removeWeek, addSpend, removeSpend } = useWt();
  const last = weeks[weeks.length - 1];
  const [week, setWeek] = useState({ date: new Date().toLocaleDateString('sv'), hours: '', rate: last ? String(last.rate) : '', tips: '', net: '', note: '' });
  const [spend, setSpend] = useState({ date: new Date().toLocaleDateString('sv'), amount: '', category: CATEGORIES[1] as string, note: '' });

  const rows = useMemo(
    () =>
      weeks.map((w) => {
        const pay = wages(w.hours, w.rate);
        const expected = expectedNet(pay.gross, taxPercent);
        return { w, pay, expected, check: checkPay(expected, w.net) };
      }),
    [weeks, taxPercent],
  );

  const totals = useMemo(() => {
    const wagesNet = rows.reduce((sum, r) => sum + (r.w.net ?? r.expected), 0);
    const tips = rows.reduce((sum, r) => sum + r.w.tips, 0);
    const spent = spends.reduce((sum, s) => sum + s.amount, 0);
    const byCategory = spends.reduce<Record<string, number>>((acc, s) => ({ ...acc, [s.category]: (acc[s.category] ?? 0) + s.amount }), {});
    return { income: round2(wagesNet + tips), tips, spent: round2(spent), saved: round2(wagesNet + tips - spent), hours: rows.reduce((sum, r) => sum + r.w.hours, 0), byCategory };
  }, [rows, spends]);

  const saveWeek = (e: FormEvent) => {
    e.preventDefault();
    const weekStart = mondayOf(week.date);
    const entry: Week = { id: weekStart, weekStart, hours: number(week.hours), rate: number(week.rate), tips: number(week.tips), net: week.net === '' ? null : number(week.net), note: week.note.trim() };
    upsertWeek(entry);
    setWeek({ ...week, hours: '', tips: '', net: '', note: '' });
  };

  const saveSpend = (e: FormEvent) => {
    e.preventDefault();
    const amount = number(spend.amount);
    if (!amount) return;
    addSpend({ date: spend.date, amount, category: spend.category, note: spend.note.trim() });
    setSpend({ ...spend, amount: '', note: '' });
  };

  const maxCategory = Math.max(1, ...Object.values(totals.byCategory));

  return (
    <>
      <h2>Заработок и расходы</h2>
      <p className="lead">Вводите часы за неделю и получайте, сколько должно выйти. Потом сверьте с настоящим чеком. Данные только в этом браузере.</p>

      <dl className="facts">
        <div><dt>Заработано</dt><dd>{usd(totals.income)}</dd></div>
        <div><dt>Потрачено</dt><dd>{usd(totals.spent)}</dd></div>
        <div><dt>Осталось</dt><dd className={totals.saved < 0 ? 'negative' : ''}>{usd(totals.saved)}</dd></div>
        <div><dt>Часов</dt><dd>{totals.hours.toLocaleString('ru')}</dd></div>
      </dl>
      {goal > 0 && (
        <>
          <progress max={goal} value={Math.max(0, totals.saved)} aria-label="Цель накоплений" />
          <p className="hint">Цель накопить: {usd(goal)}. Накоплено {usd(Math.max(0, totals.saved))}.</p>
        </>
      )}

      <div className="fuel">
        <label>Оценка налогов и вычетов, %<input type="number" min={0} max={60} value={taxPercent} onChange={(e) => set({ taxPercent: Math.max(0, Math.min(60, +e.target.value)) })} /></label>
        <label>Цель накоплений, $<input type="number" min={0} value={goal || ''} onChange={(e) => set({ goal: Math.max(0, +e.target.value) })} /></label>
      </div>
      <p className="hint">Процент — ваша собственная оценка, не официальная цифра. Подберите её по первым расчётным листкам: вычеты за жильё, форму и питание у работодателей разные.</p>

      <h3>Неделя</h3>
      <form className="entry-form" onSubmit={saveWeek}>
        <label>Любая дата недели<input type="date" value={week.date} onChange={(e) => setWeek({ ...week, date: e.target.value })} required /></label>
        <div className="fuel">
          <label>Часы<input inputMode="decimal" value={week.hours} onChange={(e) => setWeek({ ...week, hours: e.target.value })} required /></label>
          <label>Ставка, $/час<input inputMode="decimal" value={week.rate} onChange={(e) => setWeek({ ...week, rate: e.target.value })} required /></label>
          <label>Чаевые, $<input inputMode="decimal" value={week.tips} onChange={(e) => setWeek({ ...week, tips: e.target.value })} /></label>
          <label>Пришло по чеку, $<input inputMode="decimal" value={week.net} onChange={(e) => setWeek({ ...week, net: e.target.value })} placeholder="позже" /></label>
        </div>
        <label>Заметка<input value={week.note} onChange={(e) => setWeek({ ...week, note: e.target.value })} /></label>
        <button type="submit" className="primary">Сохранить неделю</button>
      </form>

      {rows.length === 0 && <p className="hint">Пока нет недель. Если неделя уже есть, повторное сохранение заменит её.</p>}
      <ul className="weeks">
        {[...rows].reverse().map(({ w, pay, expected, check }) => (
          <li key={w.id}>
            <strong>Неделя с {weekLabel(w.weekStart)}</strong>
            <span>{w.hours} ч × {usd(w.rate)}{pay.overtimeHours > 0 && `, из них ${pay.overtimeHours} ч сверхурочных`}</span>
            <span>До вычетов {usd(pay.gross)}, ожидается {usd(expected)}{w.tips > 0 && `, чаевые ${usd(w.tips)}`}</span>
            {w.net !== null && (
              <span className={check.state === 'low' ? 'warn-text' : ''}>
                Пришло {usd(w.net)}.{' '}
                {check.state === 'ok' && 'Совпадает с расчётом.'}
                {check.state === 'low' && `Меньше ожидаемого на ${usd(-check.diff)} (${-check.percent}%). Проверьте расчётный лист: часы, ставку и вычеты.`}
                {check.state === 'high' && `Больше ожидаемого на ${usd(check.diff)}. Возможно, вычетов меньше, чем вы оценили.`}
              </span>
            )}
            {w.note && <small>{w.note}</small>}
            <button type="button" className="link danger" onClick={() => removeWeek(w.id)}>Удалить неделю</button>
          </li>
        ))}
      </ul>
      <p className="hint">Сверхурочные считаются по федеральному правилу: после 40 часов в неделю 1,5 от ставки. В вашем штате и на вашей работе правила могут отличаться.</p>

      <h3>Расходы</h3>
      <form className="entry-form" onSubmit={saveSpend}>
        <div className="fuel">
          <label>Дата<input type="date" value={spend.date} onChange={(e) => setSpend({ ...spend, date: e.target.value })} required /></label>
          <label>Сумма, $<input inputMode="decimal" value={spend.amount} onChange={(e) => setSpend({ ...spend, amount: e.target.value })} required /></label>
        </div>
        <label>Категория
          <select value={spend.category} onChange={(e) => setSpend({ ...spend, category: e.target.value })}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Что<input value={spend.note} onChange={(e) => setSpend({ ...spend, note: e.target.value })} /></label>
        <button type="submit">Добавить расход</button>
      </form>

      {Object.keys(totals.byCategory).length > 0 && (
        <ul className="bars">
          {Object.entries(totals.byCategory).sort((a, b) => b[1] - a[1]).map(([name, sum]) => (
            <li key={name}><span>{name}</span><i style={{ width: `${(sum / maxCategory) * 100}%` }} /><b>{usd(sum)}</b></li>
          ))}
        </ul>
      )}
      <ul className="plain">
        {spends.slice(0, 12).map((s) => (
          <li key={s.id}>
            <span>{weekLabel(s.date)}, {s.category}{s.note && `: ${s.note}`}</span>
            <span>{usd(s.amount)} <button type="button" className="link danger" onClick={() => removeSpend(s.id)} aria-label="Удалить расход">Убрать</button></span>
          </li>
        ))}
      </ul>
      {spends.length > 12 && <p className="hint">Показаны последние 12 расходов из {spends.length}.</p>}
    </>
  );
}
