import { useMemo } from 'react';
import { activeDays, totalMiles } from '../data/route';
import { BUDGET, CHECKLIST, LINKS, NIGHTS, PACKING, TRIP } from '../trip/demo-data';
import { useStore } from '../store';
import { current } from '../trip/current';
import { PlanCustom } from './PlanCustom';

const money = (n: number) => `$${n.toLocaleString('ru', { maximumFractionDigits: 2 })}`;

export function PlanTab() {
  return current.builtin ? <DemoPlan /> : <PlanCustom />;
}

function DemoPlan() {
  const s = useStore();
  const road = useMemo(
    () => totalMiles(activeDays({ tiogaClosed: s.tiogaClosed, skipDeathValley: s.skipDeathValley })),
    [s.tiogaClosed, s.skipDeathValley],
  );
  const gallons = road / (s.mpg || TRIP.mpg);
  const fuel = gallons * s.gasPrice;
  const forecast = BUDGET.reduce((sum, b) => sum + (s.spent[b.id] ?? b.plan), 0);
  const done = CHECKLIST.filter((c) => s.checked.includes(c.id)).length;

  return (
    <>
      <h2>Подготовка</h2>

      <h3>Бюджет на человека</h3>
      <table className="budget">
        <thead><tr><th scope="col">Статья</th><th scope="col">План</th><th scope="col">Факт</th></tr></thead>
        <tbody>
          {BUDGET.map((b) => (
            <tr key={b.id}>
              <th scope="row">{b.label}</th>
              <td>{money(b.plan)}</td>
              <td>
                <input
                  type="number" min={0} inputMode="decimal" aria-label={`Факт: ${b.label}`}
                  value={s.spent[b.id] ?? ''}
                  onChange={(e) => {
                    const spent = { ...s.spent };
                    if (e.target.value === '') delete spent[b.id];
                    else spent[b.id] = Math.max(0, +e.target.value);
                    s.set({ spent });
                  }}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={forecast > TRIP.budgetPerPerson ? 'warning' : 'tip'}>
        Прогноз {money(forecast)} из {money(TRIP.budgetPerPerson)} на человека, {money(forecast * TRIP.people)} на четверых.
      </p>
      <p className="hint">Это целевая смета, а не подтверждённые цены. Там, где факт не заполнен, берётся план.</p>

      <h3>Бензин по реальным дорогам</h3>
      <div className="fuel">
        <label>Расход, MPG<input type="number" min={5} max={80} value={s.mpg} onChange={(e) => s.set({ mpg: +e.target.value })} /></label>
        <label>Цена за галлон, $<input type="number" min={0} step={0.05} value={s.gasPrice} onChange={(e) => s.set({ gasPrice: +e.target.value })} /></label>
      </div>
      <p className="tip">
        {road.toLocaleString('ru')} миль ≈ {Math.round(gallons)} галлонов ≈ {money(Math.round(fuel))} на машину, {money(Math.round(fuel / TRIP.people))} с человека. Поездки по парковкам и пробки сюда не входят.
      </p>

      <h3>Чек-лист, {done} из {CHECKLIST.length}</h3>
      <progress max={CHECKLIST.length} value={done} aria-label="Готовность" />
      <ul className="checks">
        {CHECKLIST.map((c) => (
          <li key={c.id}>
            <label>
              <input type="checkbox" checked={s.checked.includes(c.id)} onChange={() => s.toggleChecked(c.id)} />
              <span>{c.text}<small>{c.when}</small></span>
            </label>
          </li>
        ))}
      </ul>

      <h3>Что взять с собой</h3>
      <ul className="checks">
        {PACKING.map((item) => (
          <li key={item}>
            <label>
              <input type="checkbox" checked={s.checked.includes(item)} onChange={() => s.toggleChecked(item)} />
              <span>{item}</span>
            </label>
          </li>
        ))}
      </ul>

      <h3>Ночёвки</h3>
      <table className="budget">
        <thead><tr><th scope="col">Ночь</th><th scope="col">Город</th><th scope="col">Ночей</th></tr></thead>
        <tbody>{NIGHTS.map((n) => <tr key={n.when}><td>{n.when}</td><th scope="row">{n.where}</th><td>{n.count}</td></tr>)}</tbody>
      </table>

      <h3>Где бронировать</h3>
      <ul className="plain">{LINKS.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer">{l.label}</a></li>)}</ul>
      <p className="warning">За рулём только один человек. Управлять машиной вправе лишь те, кого прокатчик официально допустил. Если накопится усталость, уберите Death Valley или одну из остановок.</p>
    </>
  );
}
