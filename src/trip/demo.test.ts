import { afterEach, describe, expect, it } from 'vitest';
import { activeDays, coordsOf, totalMiles } from '../data/route';
import { hasPhotos } from '../data/photos';
import { DAYS, PARKS, STOPS } from '../data/trip';
import { buildTimeline } from '../tour/timeline';
import { stateAt } from '../services/states';
import { EMPTY_TRIP, setCurrentTrip, useTripRev } from './current';
import { DEMO_TRIP } from './demo';

const flags = { tiogaClosed: false, skipDeathValley: false };

afterEach(() => setCurrentTrip(DEMO_TRIP));

describe('встроенный пример', () => {
  it('остался прежним: 14 дней, 1 899 миль, 35 фотоостановок', () => {
    expect(DAYS).toHaveLength(14);
    expect(Math.round(totalMiles(activeDays(flags)))).toBe(1899);
    const t = buildTimeline(activeDays(flags), { coordsOf, isStop: hasPhotos, stateAt });
    expect(t.stops).toHaveLength(35);
    expect(t.stops.find((s) => s.id === 'hoover')?.day).toBe(2);
  });

  it('парки и штаты читаются из самой поездки', () => {
    expect(PARKS.map((p) => p.name).sort()).toEqual(['Death Valley', 'Grand Canyon', 'Sequoia', 'Yosemite']);
    expect(STOPS.mather.state).toBe('AZ');
  });
});

describe('смена поездки', () => {
  it('пустая поездка не ломает расчёты и увеличивает счётчик', () => {
    const before = useTripRev.getState().rev;
    setCurrentTrip(EMPTY_TRIP);
    expect(useTripRev.getState().rev).toBe(before + 1);
    expect(activeDays(flags)).toEqual([]);
    expect(Object.keys(STOPS)).toHaveLength(0);
    expect(PARKS).toEqual([]);
    const t = buildTimeline(activeDays(flags), { coordsOf, isStop: hasPhotos });
    expect(t.total).toBe(0);
    expect(t.stops).toEqual([]);
  });

  it('другая поездка сразу видна во всех модулях и без замен маршрута', () => {
    setCurrentTrip({ ...DEMO_TRIP, id: 'x', alternatives: [] });
    expect(activeDays({ tiogaClosed: true, skipDeathValley: true }).map((d) => d.key)).toEqual(DEMO_TRIP.days.map((d) => d.key));
  });
});

describe('миграция сохранённого состояния', () => {
  it('прежние пользователи остаются на примере и не теряют отметки', async () => {
    const { migrateSaved } = await import('../store');
    const old = migrateSaved({ visitedStops: ['mather'], doneDays: [2] }, 1) as { tripId: string; visitedStops: string[]; byTrip: object };
    expect(old.tripId).toBe('demo');
    expect(old.visitedStops).toEqual(['mather']);
    expect(old.byTrip).toEqual({});
  });

  it('уже обновлённое состояние не трогаем, а у нового посетителя поездки нет', async () => {
    const { migrateSaved, useStore } = await import('../store');
    expect((migrateSaved({ visitedStops: [], tripId: null }, 2) as { tripId: unknown }).tripId).toBeNull();
    expect(useStore.getState().tripId).toBeNull();
  });
});
