// Встроенный пример: поездка West Coast 2027, собранная из заранее посчитанных данных.
import extras from '../data/extras.generated.json';
import generated from '../data/route.generated.json';
import { greatCircle } from '../lib/geo';
import { ALTERNATIVES, BUDGET, DAYS, PARKS as DEMO_PARKS, STOPS as DEMO_STOPS, TRIP as DEMO_TRIP_INFO } from './demo-data';
import { PHOTO_FACTS, photosOf } from './demo-photos';
import type { Alternative, Climate, Drive, Station, Trip, TripDay, TripStop } from './model';

const data = generated as unknown as {
  places: Record<string, { lng: number; lat: number; found: string }>;
  drives: Record<string, Drive>;
};
const parkNames = Object.fromEntries(DEMO_PARKS.map((p) => [p.id, p.name]));

// Точки, найденные по номеру дома: первым идёт название случайного заведения, его убираем.
const BY_HOUSE_NUMBER = ['hollywood', 'walkoffame', 'grove'];
const addressOf = (id: string) => {
  const found = data.places[id].found;
  return BY_HOUSE_NUMBER.includes(id) ? found.slice(found.indexOf(', ') + 2) : found;
};

const stops: Record<string, TripStop> = Object.fromEntries(
  Object.values(DEMO_STOPS).map((s) => {
    const place = data.places[s.id];
    const stop: TripStop = {
      id: s.id, name: s.name, kind: s.kind, state: s.state, note: s.note,
      coords: [place.lng, place.lat], address: addressOf(s.id),
      photos: photosOf(s.id), fact: PHOTO_FACTS[s.id], wiki: s.wiki,
      park: s.park ? parkNames[s.park] : undefined, sunset: s.sunset,
    };
    return [s.id, stop];
  }),
);

const days: TripDay[] = DAYS.map((d) => ({ ...d, drive: data.drives[`d${d.n}`], key: `d${d.n}` }));

const alternatives: Alternative[] = Object.entries(ALTERNATIVES).map(([key, alt]) => ({
  flag: alt.flag, day: Number(key.slice(1)), label: alt.label, title: alt.title, stops: alt.stops,
  task: alt.task, warning: alt.warning, drive: data.drives[`${key}_alt`], key: `${key}_alt`,
}));

const at = (id: string) => [data.places[id].lng, data.places[id].lat] as [number, number];

export const DEMO_TRIP: Trip = {
  id: 'demo',
  name: 'West Coast Road Trip 2027',
  subtitle: 'Пример: 14 дней по американскому Западу',
  builtin: true,
  start: days[0].date,
  people: DEMO_TRIP_INFO.people,
  mpg: DEMO_TRIP_INFO.mpg,
  stops,
  days,
  alternatives,
  flights: [greatCircle(at('was'), at('las'))],
  extras: { climate: extras.climate as unknown as Record<string, Climate>, fuel: extras.fuel as unknown as Record<string, Station[]> },
  createdAt: 0,
};

/** Плановые суммы бюджета примера, на человека. */
export const DEMO_BUDGET = BUDGET;
