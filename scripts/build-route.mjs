// Одноразовая подготовка реальных данных маршрута: координаты, дороги, высоты.
// Запуск: npm run data
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { STOPS, DRIVES } from './stops.mjs';

const UA = 'roadtrip-app-dev/0.1';
const CACHE = new URL('./geocode-cache.json', import.meta.url);
const OUT = new URL('../src/data/route.generated.json', import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// [минДолгота, минШирота, максДолгота, максШирота]
const STATE_BBOX = {
  Nevada: [-120.01, 35.0, -114.03, 42.01],
  Arizona: [-114.83, 31.3, -109.04, 37.01],
  California: [-124.5, 32.5, -114.13, 42.01],
  Virginia: [-83.7, 36.5, -75.2, 39.5],
};

async function getJSON(url, init) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: { 'User-Agent': UA, ...init?.headers },
        signal: AbortSignal.timeout(40000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (error) {
      if (attempt >= 4) throw new Error(`${error.message}: ${url}`);
      await sleep(2000 * attempt);
    }
  }
}

function inside([lng, lat], [w, s, e, n]) {
  return lng >= w && lng <= e && lat >= s && lat <= n;
}

async function geocode() {
  const cache = JSON.parse(await readFile(CACHE, 'utf8').catch(() => '{}'));
  const places = {};
  const failures = [];
  for (const [id, stop] of Object.entries(STOPS)) {
    const key = `${stop.q}|${stop.state}`;
    if (!cache[key]) {
      const params = new URLSearchParams({
        q: `${stop.q}, ${stop.state}`,
        format: 'json',
        limit: '5',
        countrycodes: 'us',
        addressdetails: '1',
      });
      const hits = await getJSON(`https://nominatim.openstreetmap.org/search?${params}`);
      await sleep(1100);
      const hit = hits.find((h) => inside([+h.lon, +h.lat], STATE_BBOX[stop.state]));
      if (!hit) {
        failures.push(key);
        continue;
      }
      cache[key] = { lng: +(+hit.lon).toFixed(5), lat: +(+hit.lat).toFixed(5), found: hit.display_name };
      await writeFile(CACHE, JSON.stringify(cache, null, 2));
    }
    const { lng, lat, found } = cache[key];
    places[id] = { lng, lat, found };
    console.log(`${id.padEnd(18)} ${lat}, ${lng}  ${found}`);
  }
  if (failures.length) throw new Error(`Не найдены: ${failures.join('; ')}`);
  return places;
}

// Упрощение линии (Дуглас–Пекер), чтобы JSON был лёгким.
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const dx = points[b][0] - ax;
    const dy = points[b][1] - ay;
    const len = dx * dx + dy * dy || 1e-12;
    let max = 0;
    let index = -1;
    for (let i = a + 1; i < b; i++) {
      const t = Math.max(0, Math.min(1, ((points[i][0] - ax) * dx + (points[i][1] - ay) * dy) / len));
      const d = Math.hypot(points[i][0] - ax - t * dx, points[i][1] - ay - t * dy);
      if (d > max) {
        max = d;
        index = i;
      }
    }
    if (max > tolerance) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

async function drive(ids, places) {
  const coords = ids.map((id) => `${places[id].lng},${places[id].lat}`).join(';');
  const data = await getJSON(
    `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`,
  );
  if (data.code !== 'Ok') throw new Error(`OSRM ${data.code}: ${ids.join(' > ')}`);
  await sleep(1100);
  data.waypoints.forEach((w, i) => {
    if (w.distance > 600) console.warn(`  ! ${ids[i]} в ${Math.round(w.distance)} м от дороги`);
  });
  const route = data.routes[0];
  const line = simplify(route.geometry.coordinates, 0.0004).map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)]);
  return {
    miles: Math.round(route.distance / 1609.344),
    hours: +(route.duration / 3600).toFixed(1),
    line,
  };
}

function haversine([lng1, lat1], [lng2, lat2]) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.sqrt(a));
}

// Равномерные точки вдоль линии для профиля высот.
function sample(line, count) {
  const dist = [0];
  for (let i = 1; i < line.length; i++) dist.push(dist[i - 1] + haversine(line[i - 1], line[i]));
  const total = dist.at(-1);
  const out = [];
  let j = 0;
  for (let k = 0; k < count; k++) {
    const d = (total * k) / (count - 1);
    while (j < line.length - 2 && dist[j + 1] < d) j++;
    const t = Math.min(1, (d - dist[j]) / (dist[j + 1] - dist[j] || 1));
    out.push([line[j][0] + (line[j + 1][0] - line[j][0]) * t, line[j][1] + (line[j + 1][1] - line[j][1]) * t]);
  }
  return out;
}

async function elevations(line, miles) {
  const count = Math.max(24, Math.min(160, Math.round(miles / 2.5)));
  const points = sample(line, count);
  const data = await getJSON('https://valhalla1.openstreetmap.de/height', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ shape: points.map(([lon, lat]) => ({ lat, lon })) }),
  });
  await sleep(1100);
  return points.map(([lng, lat], i) => [+lng.toFixed(4), +lat.toFixed(4), Math.round(data.height[i] ?? 0)]);
}

const places = await geocode();
const out = { generatedAt: new Date().toISOString().slice(0, 10), places, drives: {} };
for (const [key, ids] of Object.entries(DRIVES)) {
  const result = await drive(ids, places);
  result.profile = await elevations(result.line, result.miles);
  out.drives[key] = result;
  const heights = result.profile.map((p) => p[2]);
  console.log(
    `${key.padEnd(10)} ${String(result.miles).padStart(4)} mi ${result.hours} h  ` +
      `высоты ${Math.min(...heights)}..${Math.max(...heights)} м, точек ${result.line.length}`,
  );
}
await mkdir(new URL('./', OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(out));
