// Фото и описания из Википедии.
import type { LngLat } from '../lib/geo';

export interface WikiInfo {
  title: string;
  extract: string;
  image?: string;
  url: string;
  coords?: LngLat;
}

const cache = new Map<string, Promise<WikiInfo | null>>();

export function wikiSummary(title: string, lang = 'en'): Promise<WikiInfo | null> {
  const key = `${lang}:${title}`;
  let request = cache.get(key);
  if (!request) {
    request = fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`)
      .then(async (res) => {
        if (!res.ok) return null;
        const d = await res.json();
        return {
          title: d.title,
          extract: d.extract,
          image: d.thumbnail?.source,
          url: d.content_urls?.desktop?.page,
        } as WikiInfo;
      })
      .catch(() => {
        cache.delete(key);
        return null;
      });
    cache.set(key, request);
  }
  return request;
}

/** Статьи о местах рядом с точкой — то, о чём стоит знать поблизости. */
export async function wikiNearby(center: LngLat, signal?: AbortSignal): Promise<WikiInfo[]> {
  const params = new URLSearchParams({
    action: 'query', format: 'json', origin: '*',
    generator: 'geosearch', ggscoord: `${center[1]}|${center[0]}`, ggsradius: '10000', ggslimit: '12',
    prop: 'pageimages|extracts|coordinates', piprop: 'thumbnail', pithumbsize: '480',
    exintro: '1', explaintext: '1', exsentences: '2', exlimit: 'max', colimit: 'max',
  });
  const res = await fetch(`https://en.wikipedia.org/w/api.php?${params}`, { signal });
  if (!res.ok) throw new Error('Википедия не отвечает.');
  const data = await res.json();
  type Page = { title: string; extract?: string; index: number; thumbnail?: { source: string }; coordinates?: { lat: number; lon: number }[] };
  return (Object.values(data.query?.pages ?? {}) as Page[])
    .sort((a, b) => a.index - b.index)
    .map((p) => ({
      title: p.title,
      extract: p.extract ?? '',
      image: p.thumbnail?.source,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`,
      coords: p.coordinates?.[0] ? [p.coordinates[0].lon, p.coordinates[0].lat] : undefined,
    }));
}
