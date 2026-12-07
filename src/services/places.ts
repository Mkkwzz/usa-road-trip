// Реальные объекты из OpenStreetMap (Overpass) и поиск по названию (Nominatim).
import { miles, type LngLat } from '../lib/geo';

export type Category = 'nature' | 'culture' | 'photo' | 'lodging' | 'fuel' | 'food' | 'supplies';

export interface Place {
  id: string;
  name: string;
  category: Category;
  type: string;
  coords: LngLat;
  address?: string;
  fee?: string;
  hours?: string;
  website?: string;
  wikipedia?: string; // название статьи вида "en:Hoover Dam"
  stars?: string;
  sunset?: boolean;
}

export const CATEGORIES: { id: Category; label: string; radius: number; filters: string[]; tip: string }[] = [
  {
    id: 'nature', label: 'Природа', radius: 40000,
    filters: ['[boundary=national_park]', '[leisure=nature_reserve]', '[natural=peak][wikipedia]', '[waterway=waterfall]', '[natural=water][wikipedia]', '[boundary=protected_area][wikipedia]'],
    tip: 'Проверьте на сайте парка, открыты ли дороги и тропы, и возьмите воду: связь вне городов бывает слабой.',
  },
  {
    id: 'culture', label: 'Города и культура', radius: 30000,
    filters: ['[tourism=museum]', '[historic][wikipedia]', '[tourism=attraction][wikipedia]', '[place~"^(city|town)$"]'],
    tip: 'Часы работы меняются по сезонам, проверьте их перед заездом.',
  },
  {
    id: 'photo', label: 'Фотоспоты', radius: 40000,
    filters: ['[tourism=viewpoint]', '[man_made=lighthouse]'],
    tip: 'Лучший свет в первый час после восхода и перед закатом. Останавливайтесь только на разрешённых площадках.',
  },
  {
    id: 'lodging', label: 'Ночлег', radius: 15000,
    filters: ['[tourism~"^(motel|hotel|hostel|camp_site|guest_house)$"]'],
    tip: 'Уточните парковку и минимальный возраст для заселения до бронирования.',
  },
  {
    id: 'fuel', label: 'Заправки', radius: 25000,
    filters: ['[amenity=fuel]'],
    tip: 'В пустыне и горах заправляйтесь, когда в баке меньше половины.',
  },
  {
    id: 'food', label: 'Еда', radius: 10000,
    filters: ['[amenity~"^(restaurant|fast_food|cafe)$"]'],
    tip: 'К чеку в США добавляется налог, а в ресторанах с обслуживанием и чаевые.',
  },
  {
    id: 'supplies', label: 'Магазины и стоянки', radius: 15000,
    filters: ['[shop~"^(supermarket|convenience)$"]', '[amenity=parking][name]', '[highway~"^(rest_area|services)$"]'],
    tip: 'Не оставляйте вещи на виду в припаркованной машине.',
  },
];

const MIRRORS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

const cache = new Map<string, PlacesResult>();

type Tags = Record<string, string>;

export function toPlace(el: { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Tags }, category: Category): Place | null {
  const tags = el.tags ?? {};
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  const name = tags['name:en'] ?? tags.name ?? tags.brand;
  if (!name || lat === undefined || lon === undefined) return null;
  const address = [
    [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' '),
    tags['addr:city'],
    tags['addr:state'],
  ].filter(Boolean).join(', ');
  return {
    id: `${el.type}/${el.id}`,
    name,
    category,
    type: (tags.tourism ?? tags.amenity ?? tags.shop ?? tags.natural ?? tags.historic ?? tags.place ?? tags.leisure ?? tags.boundary ?? tags.waterway ?? tags.highway ?? '').replace(/_/g, ' '),
    coords: [lon, lat],
    address: address || undefined,
    fee: tags.charge ?? (tags.fee === 'no' ? 'бесплатно' : tags.fee === 'yes' ? 'платно, цена не указана' : tags.fee),
    hours: tags.opening_hours,
    website: tags.website ?? tags['contact:website'],
    wikipedia: tags.wikipedia,
    stars: tags.stars,
    sunset: tags.tourism === 'viewpoint',
  };
}

export interface PlacesResult {
  places: Place[];
  backup: boolean; // true — ответил запасной поиск, список может быть неполным
}

// Запасной вариант, когда все серверы Overpass заняты.
const BACKUP_PHRASES: Record<Category, string[]> = {
  nature: ['nature reserve', 'waterfall', 'peak'],
  culture: ['museum', 'attraction'],
  photo: ['viewpoint'],
  lodging: ['hotel', 'motel', 'camp site'],
  fuel: ['gas station'],
  food: ['restaurant', 'fast food'],
  supplies: ['supermarket', 'parking'],
};

interface NominatimHit {
  osm_type: string;
  osm_id: number;
  lat: string;
  lon: string;
  type: string;
  name?: string;
  address?: Record<string, string>;
  extratags?: Tags | null;
}

export function fromNominatim(hit: NominatimHit, category: Category): Place | null {
  const a = hit.address ?? {};
  return toPlace(
    {
      type: hit.osm_type,
      id: hit.osm_id,
      lat: +hit.lat,
      lon: +hit.lon,
      tags: {
        ...hit.extratags,
        name: hit.name ?? '',
        tourism: hit.type,
        'addr:housenumber': a.house_number ?? '',
        'addr:street': a.road ?? '',
        'addr:city': a.city ?? a.town ?? a.village ?? '',
        'addr:state': a.state ?? '',
      },
    },
    category,
  );
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function backupSearch(center: LngLat, category: Category, radius: number, signal?: AbortSignal): Promise<Place[]> {
  const dLat = radius / 111000;
  const dLng = dLat / Math.cos((center[1] * Math.PI) / 180);
  const viewbox = [center[0] - dLng, center[1] + dLat, center[0] + dLng, center[1] - dLat].map((n) => n.toFixed(4)).join(',');
  const found: Place[] = [];
  let answered = 0;
  for (const [i, phrase] of BACKUP_PHRASES[category].entries()) {
    if (i) await pause(1100); // не чаще одного запроса в секунду
    signal?.throwIfAborted();
    const params = new URLSearchParams({ q: `[${phrase}]`, format: 'jsonv2', limit: '30', bounded: '1', viewbox, extratags: '1', addressdetails: '1' });
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal });
      if (!res.ok) continue;
      answered++;
      for (const hit of (await res.json()) as NominatimHit[]) {
        const place = fromNominatim(hit, category);
        if (place) found.push({ ...place, sunset: hit.type === 'viewpoint' });
      }
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }
  if (!answered) throw new Error('Поиск мест сейчас не отвечает. Попробуйте ещё раз через минуту.');
  return found;
}

function tidy(places: Place[], center: LngLat): Place[] {
  const seen = new Set<string>();
  return places
    .filter((p) => !seen.has(p.name) && !!seen.add(p.name))
    .sort((a, b) => Number(!!b.wikipedia) - Number(!!a.wikipedia) || miles(center, a.coords) - miles(center, b.coords))
    .slice(0, 40);
}

export async function placesAround(center: LngLat, category: Category, signal?: AbortSignal): Promise<PlacesResult> {
  const config = CATEGORIES.find((c) => c.id === category)!;
  const key = `${category}:${center[0].toFixed(2)},${center[1].toFixed(2)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const around = `(around:${config.radius},${center[1].toFixed(5)},${center[0].toFixed(5)})`;
  const query = `[out:json][timeout:8];(${config.filters.map((f) => `nwr${f}${around};`).join('')});out center tags 150;`;
  for (const mirror of MIRRORS) {
    try {
      const timeout = AbortSignal.timeout(9000);
      const res = await fetch(mirror, {
        method: 'POST',
        body: new URLSearchParams({ data: query }),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (json.remark?.includes('error')) continue;
      const places = (json.elements as Parameters<typeof toPlace>[0][])
        .map((el) => toPlace(el, category))
        .filter((p): p is Place => !!p);
      const result = { places: tidy(places, center), backup: false };
      cache.set(key, result);
      return result;
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }
  const result = { places: tidy(await backupSearch(center, category, config.radius, signal), center), backup: true };
  cache.set(key, result);
  return result;
}

export interface SearchHit {
  name: string;
  detail: string;
  coords: LngLat;
  bbox: [LngLat, LngLat];
}

export async function searchPlaces(q: string): Promise<SearchHit[]> {
  const params = new URLSearchParams({ q, format: 'json', limit: '6', countrycodes: 'us' });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error('Поиск временно недоступен.');
  const hits = (await res.json()) as { display_name: string; lat: string; lon: string; boundingbox: string[] }[];
  return hits.map((h) => {
    const [name, ...rest] = h.display_name.split(', ');
    const [s, n, w, e] = h.boundingbox.map(Number);
    return { name, detail: rest.join(', '), coords: [+h.lon, +h.lat], bbox: [[w, s], [e, n]] };
  });
}
