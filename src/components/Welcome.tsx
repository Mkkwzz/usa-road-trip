import { useStore } from '../store';
import { useTrips } from '../trip/registry';

/** Первый экран для нового посетителя: своя поездка или пример. */
export function Welcome() {
  const trips = useTrips((s) => s.trips);
  const { set, activateTrip } = useStore.getState();
  return (
    <>
      <h2>Спланируйте поездку по США</h2>
      <p className="lead">Выберите города и остановки. Сайт проложит дороги, покажет профиль высот, найдёт фото мест и соберёт кинорежим, паспорт, дневник и ролик для Instagram.</p>
      <div className="actions">
        <button type="button" className="primary" onClick={() => set({ tab: 'builder' })}>Создать поездку</button>
        <button type="button" onClick={() => activateTrip('demo')}>Посмотреть пример</button>
      </div>
      {trips.length > 0 && (
        <>
          <h3>Ваши поездки</h3>
          <ul className="plain">
            {trips.map((t) => (
              <li key={t.id}><button type="button" className="link" onClick={() => activateTrip(t.id)}>{t.name}</button></li>
            ))}
          </ul>
        </>
      )}
      <p className="hint">Поездки, отметки и дневник хранятся только в вашем браузере. Другие посетители их не видят.</p>
    </>
  );
}
