import { describe, expect, it } from 'vitest';
import { markStop, withVisitDates } from '../store';
import { longestGap, restStops, type Station } from './intel';

describe('дорожная помощь', () => {
  it('находит самый длинный участок без заправки, включая концы дня', () => {
    expect(longestGap([10, 20, 130], 150)).toEqual({ from: 20, to: 130, miles: 110 });
    expect(longestGap([90], 100)).toEqual({ from: 0, to: 90, miles: 90 });
    expect(longestGap([], 70).miles).toBe(70);
  });

  it('предлагает паузу каждые два часа, у заправки, если она рядом', () => {
    const stations: Station[] = [[95, 'Shell', 0, 0], [300, 'Chevron', 0, 0]];
    const rests = restStops(250, 5, stations);
    expect(rests.map((r) => r.name)).toEqual(['Shell', undefined]);
    expect(restStops(60, 1.5, stations)).toEqual([]);
  });
});

describe('даты посещений', () => {
  it('запоминает дату отметки и убирает её вместе с отметкой', () => {
    const marked = markStop({ visitedStops: [], visitedAt: {} }, 'hoover', '2027-09-03');
    expect(marked.visitedAt.hoover).toBe('2027-09-03');
    expect(markStop(marked, 'hoover', '2027-09-04')).toEqual({ visitedStops: [], visitedAt: {} });
  });

  it('старые отметки переносит без даты, не теряя их', () => {
    expect(withVisitDates({ visitedStops: ['mather'] })).toEqual({ visitedStops: ['mather'], visitedAt: { mather: '' } });
  });
});
