import { describe, expect, it } from 'vitest';
import { activeDays, coordsOf } from '../data/route';
import { hasPhotos, PHOTO_FACTS, photosOf } from '../data/photos';
import { stateAt } from '../services/states';
import { showStop, skip, startAt, step } from './player';
import { buildTimeline, dayAt, locate } from './timeline';

const flags = { tiogaClosed: false, skipDeathValley: false };
const make = (f = flags) => buildTimeline(activeDays(f), { coordsOf, isStop: hasPhotos, stateAt });
const timeline = make();
const options = { speed: 1, auto: true, duration: 5000 };

describe('шкала поездки', () => {
  it('остановки идут по порядку и не повторяются', () => {
    const miles = timeline.stops.map((s) => s.mile);
    expect([...miles].sort((a, b) => a - b)).toEqual(miles);
    expect(new Set(timeline.stops.map((s) => s.id)).size).toBe(timeline.stops.length);
    expect(timeline.stops.length).toBeGreaterThan(30);
  });

  it('каждая остановка попадает в свой день', () => {
    const day = Object.fromEntries(timeline.stops.map((s) => [s.id, s.day]));
    expect(day.hoover).toBe(2);
    expect(day.smpier).toBe(5);
    expect(day.badwater).toBe(12);
    expect(day.fremont).toBe(13);
    for (const s of timeline.stops) expect(Math.abs(dayAt(timeline, s.mile - 0.01) - s.day)).toBeLessThanOrEqual(1);
  });

  it('на дороге туда-обратно берёт первый проход после предыдущей точки', () => {
    const line: [number, number][] = [[0, 0], [1, 0], [2, 0], [1, 0], [0, 0]];
    const dist = [0, 69, 138, 207, 276];
    expect(locate(line, dist, [1, 0], 0)).toBe(69);
    expect(locate(line, dist, [1, 0], 138)).toBe(207);
  });

  it('пересекает Неваду, Аризону и Калифорнию', () => {
    expect(new Set(timeline.states.map((s) => s.name))).toEqual(new Set(['Nevada', 'Arizona', 'California']));
    expect(timeline.states[0].name).toBe('Nevada');
  });

  it('без остановок в Death Valley убирает её фото', () => {
    const ids = make({ ...flags, skipDeathValley: true }).stops.map((s) => s.id);
    expect(ids).not.toContain('badwater');
    expect(ids).not.toContain('zabriskie');
  });

  it('у каждой фотоостановки есть факт и атрибуция', () => {
    for (const { id } of timeline.stops) {
      expect(PHOTO_FACTS[id], id).toBeTruthy();
      for (const p of photosOf(id)) expect(p.author && p.license && p.page).toBeTruthy();
    }
  });
});

describe('воспроизведение', () => {
  const run = (state = startAt(timeline, 0), opts = options, until = (s: typeof state) => s.at !== null) => {
    for (let i = 0; i < 100000 && !until(state); i++) state = step(timeline, state, 50, opts);
    return state;
  };

  it('доезжает до первой остановки, стоит 5 секунд и едет дальше', () => {
    let s = run();
    expect(s.at).toBe(0);
    s = step(timeline, s, 4900, options);
    expect(s.at).toBe(0);
    s = step(timeline, s, 200, options);
    expect(s.at).toBeNull();
  });

  it('на паузе ничего не меняется, включая отсчёт', () => {
    const paused = { ...run(), status: 'paused' as const };
    expect(step(timeline, paused, 60000, options)).toBe(paused);
  });

  it('пропуск продолжает движение, «назад» возвращает к прошлой остановке', () => {
    const third = showStop(timeline, startAt(timeline, 0), 2, 5000);
    expect(skip(third).at).toBeNull();
    const back = showStop(timeline, third, 1, 5000);
    expect(back.mile).toBe(timeline.stops[1].mile);
    expect(back.next).toBe(2);
  });

  it('без автоостановок проходит весь маршрут до финала', () => {
    const done = run(startAt(timeline, 0), { ...options, auto: false, speed: 4 }, (s) => s.status === 'finished');
    expect(done.mile).toBe(timeline.total);
  });

  it('с остановками тоже доходит до конца', () => {
    let stops = 0;
    let s = startAt(timeline, 0);
    for (let i = 0; i < 200000 && s.status !== 'finished'; i++) {
      const before = s.at;
      s = step(timeline, s, 100, options);
      if (before === null && s.at !== null) stops++;
    }
    expect(s.status).toBe('finished');
    expect(stops).toBe(timeline.stops.length);
  });
});
