import { useMemo, useState, type FormEvent } from 'react';
import { balances, dollars, settle } from '../lib/money';
import { newId, useSplit } from '../wt/store';

const parse = (value: string) => Math.round(Math.max(0, Number(value.replace(',', '.')) || 0) * 100);

export function SplitTab() {
  const { people, expenses, set } = useSplit();
  const [name, setName] = useState('');
  const [form, setForm] = useState({ payer: '', amount: '', note: '', shares: [] as string[], date: new Date().toLocaleDateString('sv') });

  const balance = useMemo(() => balances(people, expenses), [people, expenses]);
  const transfers = useMemo(() => settle(balance), [balance]);
  const total = expenses.reduce((sum, e) => sum + e.cents, 0);

  const addPerson = (e: FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean || people.includes(clean)) return;
    set({ people: [...people, clean] });
    setName('');
  };

  const removePerson = (who: string) => {
    const used = expenses.some((e) => e.payer === who || e.shares.includes(who));
    if (used && !window.confirm(`${who} есть в расходах. Убрать вместе с этими тратами?`)) return;
    set({
      people: people.filter((p) => p !== who),
      expenses: expenses.filter((e) => e.payer !== who && !e.shares.includes(who)),
    });
  };

  const addExpense = (e: FormEvent) => {
    e.preventDefault();
    const cents = parse(form.amount);
    const payer = form.payer || people[0];
    const shares = form.shares.length ? form.shares : people;
    if (!cents || !payer) return;
    set({ expenses: [{ id: newId(), payer, cents, shares, note: form.note.trim(), date: form.date }, ...expenses] });
    setForm({ ...form, amount: '', note: '' });
  };

  const toggleShare = (who: string) =>
    setForm((f) => ({ ...f, shares: f.shares.includes(who) ? f.shares.filter((p) => p !== who) : [...f.shares, who] }));

  return (
    <>
      <h2>Общие расходы</h2>
      <p className="lead">Кто платил за бензин, мотель и еду. В конце приложение покажет, кто кому должен. Пока вводит один человек, данные лежат в его браузере.</p>

      <form className="add-row" onSubmit={addPerson}>
        <label>Участник<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Имя" maxLength={30} /></label>
        <button type="submit">Добавить</button>
      </form>
      <ul className="chips">
        {people.map((p) => (
          <li key={p}><button type="button" onClick={() => removePerson(p)} aria-label={`Убрать ${p}`}>{p} ×</button></li>
        ))}
      </ul>

      {people.length >= 2 && (
        <form className="entry-form" onSubmit={addExpense}>
          <h3>Новая трата</h3>
          <div className="fuel">
            <label>Платил(а)
              <select value={form.payer || people[0]} onChange={(e) => setForm({ ...form, payer: e.target.value })}>
                {people.map((p) => <option key={p}>{p}</option>)}
              </select>
            </label>
            <label>Сумма, $<input inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></label>
          </div>
          <label>За что<input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="бензин, мотель, обед" /></label>
          <fieldset>
            <legend>Делят поровну (никого не выбрано — все)</legend>
            {people.map((p) => (
              <label key={p} className="check-inline"><input type="checkbox" checked={form.shares.includes(p)} onChange={() => toggleShare(p)} />{p}</label>
            ))}
          </fieldset>
          <button type="submit" className="primary">Записать</button>
        </form>
      )}
      {people.length < 2 && <p className="hint">Добавьте хотя бы двух участников.</p>}

      {expenses.length > 0 && (
        <>
          <h3>Итог, всего {dollars(total)}</h3>
          <ul className="plain">
            {people.map((p) => (
              <li key={p}><span>{p}</span><span className={balance[p] < 0 ? 'negative' : ''}>{balance[p] >= 0 ? 'ему должны' : 'должен(на)'} {dollars(Math.abs(balance[p]))}</span></li>
            ))}
          </ul>
          <h4>Как рассчитаться</h4>
          {transfers.length === 0 ? <p className="hint">Все в расчёте.</p> : (
            <ul className="tasks">
              {transfers.map((t) => <li key={`${t.from}-${t.to}`}>{t.from} переводит {t.to} {dollars(t.cents)}</li>)}
            </ul>
          )}
          <h4>Траты</h4>
          <ul className="plain">
            {expenses.map((e) => (
              <li key={e.id}>
                <span>{e.note || 'Без названия'}<small>платил(а) {e.payer}, делят: {e.shares.length === people.length ? 'все' : e.shares.join(', ')}</small></span>
                <span>{dollars(e.cents)} <button type="button" className="link danger" onClick={() => set({ expenses: expenses.filter((x) => x.id !== e.id) })}>Убрать</button></span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
