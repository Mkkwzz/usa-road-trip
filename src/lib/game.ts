// Прогресс путешествия: считается из отметок пользователя, ничего не хранит.
import { PARKS, STOPS, type ParkId, type StateCode } from '../data/trip';
import { current } from '../trip/current';

export interface PlaceVisit {
  kind: string;
  sunset?: boolean;
  state?: string;
}

export interface Progress {
  visitedStops: string[];
  doneDays: { n: number; miles: number }[];
  places: PlaceVisit[]; // посещённые места вне основного маршрута
  journalCount: number;
}

export interface Stats {
  miles: number;
  states: StateCode[];
  cities: string[];
  parks: ParkId[];
  sunsets: number;
  locations: number;
  xp: number;
}

export function stats(p: Progress): Stats {
  const stops = p.visitedStops.map((id) => STOPS[id]).filter(Boolean);
  const miles = p.doneDays.reduce((sum, d) => sum + d.miles, 0);
  const states = [...new Set(stops.map((s) => s.state))];
  const cities = stops.filter((s) => s.kind === 'city').map((s) => s.name);
  const parks = PARKS.map((x) => x.id).filter((id) => stops.some((s) => s.park === id));
  const sunsets = stops.filter((s) => s.sunset).length + p.places.filter((x) => x.sunset).length;
  const locations = stops.length + p.places.length;
  const xp =
    stops.length * 50 + p.places.length * 40 + states.length * 150 + parks.length * 250 +
    Math.round(miles) + p.journalCount * 30;
  return { miles, states, cities, parks, sunsets, locations, xp };
}

const LEVELS = [
  { xp: 0, title: 'Пассажир' },
  { xp: 300, title: 'Штурман' },
  { xp: 900, title: 'Путник' },
  { xp: 1800, title: 'Исследователь' },
  { xp: 3000, title: 'Первопроходец' },
  { xp: 4500, title: 'Легенда Запада' },
];

export function level(xp: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
  const next = LEVELS[i + 1];
  return {
    n: i + 1,
    title: LEVELS[i].title,
    nextXp: next?.xp,
    ratio: next ? (xp - LEVELS[i].xp) / (next.xp - LEVELS[i].xp) : 1,
  };
}

export interface Achievement {
  id: string;
  title: string;
  goal: string;
  value: number;
  target: number;
}

export function achievements(s: Stats, journalCount: number, visited: string[]): Achievement[] {
  const a = (id: string, title: string, goal: string, value: number, target: number): Achievement => ({
    id, title, goal, value: Math.min(value, target), target,
  });
  const totalStops = Object.keys(STOPS).length;
  const cityStops = Object.values(STOPS).filter((x) => x.kind === 'city').length;
  return [
    a('first-mile', 'First Mile', 'Проехать первую милю', Math.floor(s.miles), 1),
    a('state-explorer', 'State Explorer', 'Побывать в первом штате', s.states.length, 1),
    a('three-states', 'Three States', 'Побывать в трёх штатах', s.states.length, 3),
    a('park-hunter', 'National Park Hunter', 'Первый национальный парк', s.parks.length, 1),
    ...(PARKS.length >= 2 ? [a('park-collector', 'Park Collector', `Все парки маршрута (${PARKS.length})`, s.parks.length, PARKS.length)] : []),
    a('road-warrior', 'Road Warrior', 'Проехать 1 000 миль', Math.floor(s.miles), 1000),
    a('sunset-hunter', 'Sunset Hunter', 'Три красивые точки для заката', s.sunsets, 3),
    ...(current.builtin ? [
      a('route-66', 'Route 66', 'Seligman, Kingman и Santa Monica Pier', ['seligman', 'kingman', 'smpier'].filter((id) => visited.includes(id)).length, 3),
      a('big-and-small', 'Низко и высоко', 'Badwater Basin и Tenaya Lake', ['badwater', 'tenaya'].filter((id) => visited.includes(id)).length, 2),
    ] : []),
    a('storyteller', 'Storyteller', 'Пять записей в дневнике', journalCount, 5),
    ...(totalStops >= 8 ? [a('collector', 'Collector', `${Math.min(25, totalStops)} уникальных мест`, s.locations, Math.min(25, totalStops))] : []),
    ...(cityStops >= 3 ? [a('city-hopper', 'City Hopper', `Городов: ${Math.min(8, cityStops)}`, s.cities.length, Math.min(8, cityStops))] : []),
  ];
}
