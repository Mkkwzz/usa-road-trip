import { describe, expect, it } from 'vitest';
import { daysFromBreaks, kindOf, pool, splitByHours, toHit } from './build';

describe('разбивка по дням', () => {
  it('начинает новый день, когда лимит часов превышен', () => {
    // остановки 0..5, отрезки между ними
    const legs = [{ hours: 3 }, { hours: 3 }, { hours: 3 }, { hours: 5 }, { hours: 2 }];
    expect(splitByHours(legs, 8)).toEqual([2, 4]);
  });

  it('очень длинный отрезок занимает день сам и не зацикливает разбивку', () => {
    expect(splitByHours([{ hours: 12 }, { hours: 1 }], 8)).toEqual([1]);
    expect(splitByHours([{ hours: 12 }], 8)).toEqual([]);
  });

  it('собирает остановки дня, начиная с места ночёвки прошлого дня', () => {
    expect(daysFromBreaks(6, [2, 3])).toEqual([[0, 1, 2], [2, 3], [3, 4, 5]]);
    expect(daysFromBreaks(4, [])).toEqual([[0, 1, 2, 3]]);
  });

  it('игнорирует лишние и повторные границы', () => {
    expect(daysFromBreaks(4, [0, 3, 9, 2, 2])).toEqual([[0, 1, 2], [2, 3]]);
    expect(daysFromBreaks(1, [])).toEqual([[0]]);
  });
});

describe('поиск мест', () => {
  it('определяет тип места по данным OpenStreetMap', () => {
    expect(kindOf('boundary', 'national_park')).toBe('park');
    expect(kindOf('place', 'city')).toBe('city');
    expect(kindOf('aeroway', 'aerodrome')).toBe('airport');
    expect(kindOf('natural', 'peak')).toBe('nature');
    expect(kindOf('tourism', 'attraction')).toBe('landmark');
    expect(kindOf('boundary', 'administrative', 'city')).toBe('city');
    expect(kindOf('boundary', 'administrative', 'county')).toBe('landmark');
  });

  it('считает парком и мемориалы с «National» в названии', () => {
    const hit = toHit({ lat: '43.8', lon: '-102.2', name: 'Badlands National Park', display_name: 'Badlands National Park, South Dakota', category: 'boundary', type: 'protected_area' });
    expect(hit.park).toBe('Badlands National Park');
    expect(toHit({ lat: '41', lon: '-87', name: 'Chicago', display_name: 'Chicago, Illinois', category: 'place', type: 'city' }).park).toBeUndefined();
  });

  it('превращает строку Nominatim в место со штатом и парком', () => {
    const hit = toHit({ lat: '44.6', lon: '-110.5', name: 'Yellowstone National Park', display_name: 'Yellowstone National Park, Teton County, Wyoming, United States', category: 'boundary', type: 'national_park', extratags: { wikipedia: 'en:Yellowstone National Park' } });
    expect(hit).toMatchObject({ name: 'Yellowstone National Park', kind: 'park', state: 'WY', park: 'Yellowstone National Park', wiki: 'en:Yellowstone National Park' });
    expect(hit.coords).toEqual([-110.5, 44.6]);
  });
});

describe('пул заданий', () => {
  it('сохраняет порядок результатов и не превышает число одновременных заданий', async () => {
    let running = 0;
    let peak = 0;
    const out = await pool([1, 2, 3, 4, 5, 6], 2, async (n) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      return n * 10;
    });
    expect(out).toEqual([10, 20, 30, 40, 50, 60]);
    expect(peak).toBeLessThanOrEqual(2);
  });
});
