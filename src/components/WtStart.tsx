import { useMemo } from 'react';
import { CHECKED_ON, dayDiff, dueDate, PHASES, STEPS, type Step } from '../wt/data';
import { useWt } from '../wt/store';

const dateFormat = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const show = (iso: string) => dateFormat.format(new Date(`${iso}T12:00:00Z`));
const today = () => new Date().toLocaleDateString('sv');

function status(step: Step, due: string | null, done: boolean) {
  if (done) return { text: 'сделано', tone: 'done' };
  if (!due) return { text: 'укажите даты', tone: 'idle' };
  const left = dayDiff(due, today());
  if (step.id === 'arrive') return { text: `не раньше ${show(due)}`, tone: 'idle' };
  if (left < 0) return { text: `просрочено на ${-left} дн.`, tone: 'late' };
  if (left <= 14) return { text: left === 0 ? 'сегодня' : `через ${left} дн.`, tone: 'soon' };
  return { text: show(due), tone: 'idle' };
}

export function WtStart() {
  const { dates, done, set, toggleStep } = useWt();
  const finished = STEPS.filter((s) => done[s.id]).length;
  const next = useMemo(() => {
    const open = STEPS.filter((s) => !done[s.id]).map((s) => ({ s, due: dueDate(s, dates) })).filter((x) => x.due);
    return open.sort((a, b) => a.due!.localeCompare(b.due!))[0];
  }, [dates, done]);

  return (
    <>
      <h2>План Work and Travel</h2>
      <p className="lead">Введите три даты из вашего DS-2019, и каждый шаг получит срок. Всё хранится только в этом браузере.</p>

      <div className="date-grid">
        <label>Вылет<input type="date" value={dates.departure} onChange={(e) => set({ dates: { ...dates, departure: e.target.value } })} /></label>
        <label>Начало программы<input type="date" value={dates.start} onChange={(e) => set({ dates: { ...dates, start: e.target.value } })} /></label>
        <label>Конец программы<input type="date" value={dates.end} onChange={(e) => set({ dates: { ...dates, end: e.target.value } })} /></label>
      </div>
      {dates.start && dates.end && dayDiff(dates.end, dates.start) > 123 && (
        <p className="warning">В DS-2019 больше четырёх месяцев между началом и концом. По правилам программа Summer Work Travel длится не больше четырёх месяцев, проверьте даты.</p>
      )}

      <progress max={STEPS.length} value={finished} aria-label="Выполнено шагов" />
      <p className="hint">Сделано {finished} из {STEPS.length}.{next && ` Ближайшее: ${next.s.title} (${show(next.due!)}).`}</p>

      {(Object.keys(PHASES) as Step['phase'][]).map((phase) => (
        <section key={phase}>
          <h3>{PHASES[phase]}</h3>
          <ul className="steps">
            {STEPS.filter((s) => s.phase === phase).map((step) => {
              const state = status(step, dueDate(step, dates), !!done[step.id]);
              return (
                <li key={step.id} className={done[step.id] ? 'finished' : ''}>
                  <label>
                    <input type="checkbox" checked={!!done[step.id]} onChange={() => toggleStep(step.id)} />
                    <span>
                      {step.title}
                      <small className={`chip ${state.tone}`}>{state.text}</small>
                    </span>
                  </label>
                  <details>
                    <summary>Подробнее</summary>
                    <p>{step.detail}</p>
                    <p className="hint">
                      {step.official ? 'Срок задан правилом.' : 'Срок — моя рекомендация, не требование.'}{' '}
                      {step.verified ? `Сверено с официальным источником ${show(CHECKED_ON)}.` : 'Не проверено по официальному источнику, уточните у спонсора.'}
                      {step.source && <> <a href={step.source.url} target="_blank" rel="noreferrer">{step.source.label}</a></>}
                    </p>
                  </details>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="hint">Это справочник, а не юридическая консультация. Правила и суммы меняются, последнее слово за вашим спонсором и официальными сайтами.</p>
    </>
  );
}
