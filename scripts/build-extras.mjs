// Климат в датах поездки (Open-Meteo, архив) и заправки вдоль дорог (OpenStreetMap).
// Запуск: npm run extras
import { readFile, writeFile } from 'node:fs/promises';

const UA = 'roadtrip-app-dev/0.1';
const OUT = new URL('../src/data/extras.generated.json', import.meta.url);
const route = JSON.parse(await readFile(new URL('../src/data/route.generated.json', import.meta.url), 'utf8'));
const out = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{"climate":{},"fuel":{}}'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const save = () => writeFile(OUT, JSON.stringify(out));

const CLIMATE_POINTS = ['strip', 'mather', 'hollywood', 'threerivers', 'sherman', 'valley', 'elportal', 'tenaya', 'lonepine', 'furnace'];
const YEARS = [2021, 2022, 2023, 2024, 2025];

for (const id of CLIMATE_POINTS) {
  if (out.climate[id]) continue;
  const { lat, lng } = route.places[id];
  const highs = [];
  const lows = [];
  let wet = 0;
  for (const year of YEARS) {
    const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}&start_date=${year}-09-02&end_date=${year}-09-15&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`;
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    const { daily } = await res.json();
    highs.push(...daily.temperature_2m_max);
    lows.push(...daily.temperature_2m_min);
    wet += daily.precipitation_sum.filter((mm) => mm >= 1).length;
    await sleep(500);
  }
  const mean = (list) => Math.round(list.reduce((a, b) => a + b, 0) / list.length);
  out.climate[id] = { high: mean(highs), low: mean(lows), max: Math.round(Math.max(...highs)), wetDays: Math.round((wet / highs.length) * 100), years: `${YEARS[0]}–${YEARS.at(-1)}` };
  console.log(id, out.climate[id]);
  await save();
}

const MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

async function overpass(query) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const mirror = MIRRORS[attempt % MIRRORS.length];
    try {
      const res = await fetch(mirror, { method: 'POST', headers: { 'User-Agent': UA }, body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(90000) });
      const data = await res.json();
      if (!data.remark?.includes('error')) return data.elements;
    } catch {
      // следующее зеркало
    }
    await sleep(3000 + attempt * 1500);
  }
  return null;
}

const rad = Math.PI / 180;
const miles = ([a, b], [c, d]) => 2 * 3958.8 * Math.asin(Math.sqrt(Math.sin(((d - b) * rad) / 2) ** 2 + Math.cos(b * rad) * Math.cos(d * rad) * Math.sin(((c - a) * rad) / 2) ** 2));

// Прямоугольники вдоль дороги: такие запросы серверу намного легче, чем «вокруг линии».
function boxes(line) {
  const result = [];
  let box = null;
  for (const [x, y] of line) {
    const next = box ? [Math.min(box[0], y), Math.min(box[1], x), Math.max(box[2], y), Math.max(box[3], x)] : [y, x, y, x];
    if (box && (next[2] - next[0] > 0.35 || next[3] - next[1] > 0.35)) {
      result.push(box);
      box = [y, x, y, x];
    } else box = next;
  }
  if (box) result.push(box);
  return result.map(([s, w, n, e]) => `(${(s - 0.02).toFixed(3)},${(w - 0.025).toFixed(3)},${(n + 0.02).toFixed(3)},${(e + 0.025).toFixed(3)})`);
}

for (const [key, drive] of Object.entries(route.drives)) {
  if (out.fuel[key]) continue;
  const elements = await overpass(`[out:json][timeout:60];(${boxes(drive.line).map((b) => `nwr[amenity=fuel]${b};`).join('')});out center tags;`);
  if (!elements) {
    console.log(key, 'сервер не ответил');
    continue;
  }
  const dist = [0];
  for (let i = 1; i < drive.line.length; i++) dist.push(dist[i - 1] + miles(drive.line[i - 1], drive.line[i]));
  const scale = drive.miles / dist.at(-1);
  const stations = [];
  for (const el of elements) {
    const p = [el.lon ?? el.center?.lon, el.lat ?? el.center?.lat];
    let best = Infinity;
    let at = 0;
    drive.line.forEach((q, i) => {
      const d = miles(p, q);
      if (d < best) {
        best = d;
        at = dist[i] * scale;
      }
    });
    if (best <= 1.2) stations.push([Math.round(at * 10) / 10, el.tags?.brand ?? el.tags?.name ?? 'Заправка', +p[0].toFixed(4), +p[1].toFixed(4)]);
  }
  out.fuel[key] = stations.sort((a, b) => a[0] - b[0]);
  console.log(key, 'заправок', stations.length);
  await save();
  await sleep(2500);
}
out.generatedAt = new Date().toISOString().slice(0, 10);
await save();
