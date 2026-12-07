import { describe, expect, it } from 'vitest';
import { activeDays, totalMiles } from '../data/route';
import { DAYS, STOPS } from '../data/trip';
import { achievements, level, stats } from './game';
import { formatRanges, miles, nearestOnLine } from './geo';
import { insertIndex } from './insert';

const flags = { tiogaClosed: false, skipDeathValley: false };

describe('данные маршрута', () => {
  it('у каждого дня есть дорога, а у остановок описание', () => {
    for (const day of activeDays(flags)) {
      expect(day.drive.line.length).toBeGreaterThan(1);
      for (const id of day.stops) expect(STOPS[id], id).toBeDefined();
    }
    expect(DAYS).toHaveLength(14);
  });

  it('замены меняют пробег', () => {
    const base = totalMiles(activeDays(flags));
    expect(totalMiles(activeDays({ ...flags, tiogaClosed: true }))).toBeGreaterThan(base);
  });
});

describe('геометрия', () => {
  it('расстояние Las Vegas — Los Angeles около 228 миль по прямой', () => {
    expect(miles([-115.17, 36.11], [-118.24, 34.05])).toBeGreaterThan(215);
    expect(miles([-115.17, 36.11], [-118.24, 34.05])).toBeLessThan(240);
  });

  it('находит проекцию на отрезок, а не только вершину', () => {
    const near = nearestOnLine([-110, 36], [[-111, 35], [-109, 35]]);
    expect(near.point[0]).toBeCloseTo(-110, 1);
    expect(near.miles).toBeCloseTo(69, 0);
  });

  it('склеивает соседние дни в диапазоны', () => {
    expect(formatRanges([1, 12, 13])).toBe('1, 12–13');
  });

  it('вставляет новую остановку между ближайшими соседями', () => {
    expect(insertIndex([[0, 0], [1, 0], [2, 0]], [1.5, 0.1])).toBe(2);
  });
});

describe('игра', () => {
  it('пустой прогресс — ноль', () => {
    const s = stats({ visitedStops: [], doneDays: [], places: [], journalCount: 0 });
    expect(s.xp).toBe(0);
    expect(achievements(s, 0, []).every((a) => a.value === 0)).toBe(true);
    expect(level(0).n).toBe(1);
  });

  it('считает штаты, парки и достижения', () => {
    const visited = ['mather', 'yavapai', 'hoover'];
    const s = stats({ visitedStops: visited, doneDays: [{ n: 2, miles: 288 }], places: [], journalCount: 0 });
    expect(s.states.sort()).toEqual(['AZ', 'NV']);
    expect(s.parks).toEqual(['grand-canyon']);
    expect(achievements(s, 0, visited).find((a) => a.id === 'first-mile')?.value).toBe(1);
  });
});
