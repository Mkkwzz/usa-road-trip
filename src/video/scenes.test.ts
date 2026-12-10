import { describe, expect, it } from 'vitest';
import { buildSegments } from './compose';
import { evenly, fitCount } from './scenes';

describe('монтаж', () => {
  it('раскладывает ролик: вступление, дорога и карточка на каждую остановку, итоги', () => {
    const { segments, duration } = buildSegments({ scenes: [{}, {}] as never, introSeconds: 2, legSeconds: 1, sceneSeconds: 3, outroSeconds: 4 });
    expect(segments.map((s) => s.kind)).toEqual(['intro', 'leg', 'card', 'leg', 'card', 'outro']);
    expect(duration).toBe(2 + 2 * (1 + 3) + 4);
    expect(segments.every((s, i) => i === 0 || s.start === segments[i - 1].end)).toBe(true);
  });

  it('без остановок остаются вступление и итоги', () => {
    expect(buildSegments({ scenes: [], introSeconds: 2, legSeconds: 1, sceneSeconds: 3, outroSeconds: 4 }).duration).toBe(6);
  });

  it('выбирает остановки равномерно и не теряет края', () => {
    const list = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(evenly(list, 4)).toEqual([1, 4, 7, 10]);
    expect(evenly(list, 1)).toEqual([1]);
    expect(evenly(list, 20)).toBe(list);
    expect(evenly(list, 0)).toEqual([]);
  });

  it('считает, сколько остановок влезет в 30 и 60 секунд', () => {
    expect(fitCount(30, 2.8)).toBe(5);
    expect(fitCount(60, 2.8)).toBe(13);
    expect(fitCount(5, 2.8)).toBe(1);
  });
});
