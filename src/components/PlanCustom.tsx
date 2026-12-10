import { useMemo } from 'react';
import { activeDays, totalMiles } from '../data/route';
import { useStore } from '../store';
import { current } from '../trip/current';

const money = (n: number) => `$${n.toLocaleString('ru', { maximumFractionDigits: 2 })}`;

const LINES = [
  { id: 'gas', label: 'Бензин' },
  { id: 'lodging', label: 'Жильё' },
  { id: 'food', label: 'Питание' },
  { id: 'tickets', label: 'Билеты и входы' },
  { id: 'other', label: 'Парковки и прочее' },
];

const CHECKS = [
  'Забронировать машину и сверить условия проката',
  'Забронировать жильё на все ночи',
  'Проверить, нужен ли пропуск в национальные парки',
  'Проверить закрытые дороги и перевалы за 1–2 недели',
  'Скачать офлайн-карты',
  'Проверить машину, страховку и аптечку в день получения',
];

const PACKING = ['Документы и права', 'Кредитная карта', 'Power bank и зарядка в машину', 'Солнцезащитные очки', 'Удобная обувь', 'Бутылки для воды', 'Аптечка', 'Тёплая одежда для вечеров'];

const LINKS = [
  { label: 'Booking.com', url: 'https://www.booking.com' },
  { label: 'Airbnb', url: 'https://www.airbnb.com' },
  { label: 'Recreation.gov', url: 'https://www.recreation.gov' },
  { label: 'Национальные парки: nps.gov', url: 'https://www.nps.gov' },
];

/** План и бюджет своей поездки: суммы вводит сам пользователь, бензин считается по милям. */
export function PlanCustom() {
  const s = useStore();
  const days = useMemo(() => activeDays(s), [s.tiogaClosed, s.skipDeathValley]);
  const miles = totalMiles(days);
  const people = Math.max(1, current.people);
  const fuelCar = (miles / (s.mpg || 25)) * s.gasPrice;
  const planned = (id: string) => (id === 'gas' ? Math.round(fuelCar / people) : (s.planned[id] ?? 0));
  const total = LINES.reduce((sum, l) => sum + (s.spent[l.id] ?? planned(l.id)), 0);
  const nights = useMemo(() => {
    const count = new Map<string, number>();
    days.slice(0, -1).forEach((d) => d.night && count.set(d.night, (count.get(d.night) ?? 0) + 1));
    return [...count];
  }, [days]);
  const checks = [...CHECKS, ...PACKING];
  const done = checks.filter((c) => s.checked.includes(c)).length;

  return (
    <>
      <h2>Подготовка</h2>
      <dl className="facts">
        <div><dt>По дорогам</dt><dd>{Math.round(miles).toLocaleString('ru')} миль</dd></div>
        <div><dt>Дней</dt><dd>{days.length}</dd></div>
        <div><dt>Ночей</dt><dd>{Math.max(0, days.length - 1)}</dd></div>
      </dl>

      <h3>Бензин по реальным дорогам</h3>
      <div className="fuel">
        <label>Расход, MPG<input type="number" min={5} max={80} value={s.mpg} onChange={(e) => s.set({ mpg: +e.target.value })} /></label>
        <label>Цена за галлон, $<input type="number" min={0} step={0.05} value={s.gasPrice} onChange={(e) => s.set({ gasPrice: +e.target.value })} /></label>
      </div>
      <p className="tip">{Math.round(miles).toLocaleString('ru')} миль ≈ {Math.round(miles / (s.mpg || 25))} галлонов ≈ {money(Math.round(fuelCar))} на машину, {money(Math.round(fuelCar / people))} с человека.</p>

      <h3>Бюджет на человека</h3>
      <table className="budget">
        <thead><tr><th scope="col">Статья</th><th scope="col">План</th><th scope="col">Факт</th></tr></thead>
        <tbody>
          {LINES.map((l) => (
            <tr key={l.id}>
              <th scope="row">{l.label}</th>
              <td>
                {l.id === 'gas' ? money(planned(l.id)) : (
                  <input type="number" min={0} inputMode="decimal" aria-label={`План: ${l.label}`} value={s.planned[l.id] ?? ''} onChange={(e) => s.set({ planned: { ...s.planned, [l.id]: e.target.value === '' ? 0 : Math.max(0, +e.target.value) } })} />
                )}
              </td>
              <td>
                <input type="number" min={0} inputMode="decimal" aria-label={`Факт: ${l.label}`} value={s.spent[l.id] ?? ''}
                  onChange={(e) => { const spent = { ...s.spent }; if (e.target.value === '') delete spent[l.id]; else spent[l.id] = Math.max(0, +e.target.value); s.set({ spent }); }} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="tip">Прогноз {money(total)} на человека, {money(total * people)} на {people} {people === 1 ? 'человека' : 'человек'}. Где факт не заполнен, берётся план.</p>

      <h3>Чек-лист, {done} из {checks.length}</h3>
      <progress max={checks.length} value={done} aria-label="Готовность" />
      <ul className="checks">
        {checks.map((c) => (
          <li key={c}>
            <label>
              <input type="checkbox" checked={s.checked.includes(c)} onChange={() => s.toggleChecked(c)} />
              <span>{c}</span>
            </label>
          </li>
        ))}
      </ul>

      {nights.length > 0 && (
        <>
          <h3>Ночёвки</h3>
          <table className="budget">
            <thead><tr><th scope="col">Где</th><th scope="col">Ночей</th></tr></thead>
            <tbody>{nights.map(([where, count]) => <tr key={where}><th scope="row">{where}</th><td>{count}</td></tr>)}</tbody>
          </table>
        </>
      )}

      <h3>Где бронировать</h3>
      <ul className="plain">{LINKS.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer">{l.label}</a></li>)}</ul>
    </>
  );
}
