// Оператор: двигает машину и камеру по состоянию воспроизведения.
import type { Feature } from 'geojson';
import { Marker, type GeoJSONSource, type Map as MapLibre } from 'maplibre-gl';
import { useEffect } from 'react';
import { bearing, bounds, pointAt, type LngLat } from '../lib/geo';
import { useStore } from '../store';
import { step } from './player';
import { useTour, useTourSettings } from './store';

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

function padding() {
  if (window.innerWidth <= 800) return { top: Math.round(window.innerHeight * 0.42), left: 20, right: 20, bottom: 150 };
  return { top: 90, left: 40, right: Math.min(480, window.innerWidth * 0.36), bottom: 140 };
}

const collection = (features: Feature[]) => ({ type: 'FeatureCollection' as const, features });

export function useDirector(map: MapLibre | null) {
  const active = useTour((s) => s.active);
  const timeline = useTour((s) => s.timeline);

  useEffect(() => {
    if (!map || !active || !timeline) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const previousMode = useStore.getState().mapMode;
    useStore.getState().set({ mapMode: '3d' });

    const car = document.createElement('div');
    car.className = 'car';
    const marker = new Marker({ element: car }).setLngLat(timeline.line[0]).addTo(map);
    const label = document.createElement('div');
    label.className = 'tour-label';
    const name = new Marker({ element: label, anchor: 'bottom', offset: [0, -14] }).setLngLat(timeline.line[0]).addTo(map);

    const driven = map.getSource('driven') as GeoJSONSource;
    const dots = map.getSource('tour-stops') as GeoJSONSource;

    const at = (mile: number): LngLat => pointAt(timeline.line, timeline.dist, mile);
    const camera = {
      center: at(useTour.getState().play.mile),
      zoom: clamp(map.getZoom(), 6, 11),
      bearing: map.getBearing(),
    };
    if (import.meta.env.DEV) (window as unknown as { tour: typeof useTour }).tour = useTour;
    let frame = 0;
    let last = 0;
    let drawn = 0;
    let dotKey = '';
    let finished = false;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const ms = last ? Math.min(100, now - last) : 16;
      last = now;
      const tour = useTour.getState();
      const settings = useTourSettings.getState();
      const play = step(timeline, tour.play, ms, {
        speed: settings.speed,
        auto: settings.auto,
        duration: settings.seconds * 1000,
        jump: reduced,
      });
      if (play !== tour.play) useTour.setState({ play });

      const position = at(play.mile);
      marker.setLngLat(position);

      const stop = timeline.stops[play.at ?? play.next];
      const near = stop ? Math.abs(stop.mile - play.mile) : Infinity;
      if (stop && (play.at !== null || near < 12)) {
        label.textContent = tour.content[stop.id]?.title ?? '';
        label.hidden = false;
        name.setLngLat(stop.coords);
      } else label.hidden = true;

      // Пройденная часть и точки остановок обновляются несколько раз в секунду, а не каждый кадр.
      if (now - drawn > 160) {
        drawn = now;
        const upto = timeline.dist.findIndex((d) => d > play.mile);
        const coordinates = [...timeline.line.slice(0, upto < 0 ? undefined : upto), position];
        driven.setData(collection(coordinates.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } }] : []));
        const shown = timeline.stops.filter((s) => s.mile <= play.mile + 30);
        const key = `${shown.length}:${play.next}`;
        if (key !== dotKey) {
          dotKey = key;
          dots.setData(collection(shown.map((s) => ({ type: 'Feature', properties: { passed: s.mile <= play.mile + 0.1 }, geometry: { type: 'Point', coordinates: s.coords } }))));
        }
      }

      if (play.status === 'finished') {
        if (!finished) {
          finished = true;
          map.fitBounds(bounds(timeline.line), { padding: 60, pitch: 35, bearing: 0, duration: reduced ? 0 : 3200 });
        }
        return;
      }
      finished = false;
      if (tour.free || play.status === 'paused') {
        // Камера свободна: запоминаем, откуда продолжать плавно.
        const c = map.getCenter();
        Object.assign(camera, { center: [c.lng, c.lat], zoom: map.getZoom(), bearing: map.getBearing() });
        return;
      }

      const gap = Math.hypot(position[0] - camera.center[0], position[1] - camera.center[1]);
      // Близко к остановке — крупно, на длинных перегонах и больших прыжках — выше над землёй.
      const wanted = play.at !== null ? 12.2 : clamp(12.2 - Math.log2(1 + near) * 0.82, 7.4, 12.2);
      const targetZoom = Math.min(wanted, clamp(10.5 - Math.log2(1 + gap * 12), 5.5, 12.2));
      const lookAhead = at(Math.min(timeline.total, play.mile + 6));
      let targetBearing = camera.bearing;
      if (play.at !== null) targetBearing = camera.bearing + ms * 0.0022; // медленный облёт на остановке
      else if (lookAhead[0] !== position[0] || lookAhead[1] !== position[1]) targetBearing = bearing(position, lookAhead);

      const ease = reduced ? 1 : 1 - Math.exp(-ms / 260);
      const turn = reduced ? 1 : 1 - Math.exp(-ms / 1100);
      camera.center = [camera.center[0] + (position[0] - camera.center[0]) * ease, camera.center[1] + (position[1] - camera.center[1]) * ease];
      camera.zoom += (targetZoom - camera.zoom) * turn;
      camera.bearing += (((targetBearing - camera.bearing + 540) % 360) - 180) * turn;
      map.jumpTo({ center: camera.center, zoom: camera.zoom, bearing: reduced ? 0 : camera.bearing, pitch: reduced ? 0 : 58, padding: padding() });
    };
    frame = requestAnimationFrame(tick);

    const take = () => {
      useTour.setState({ free: true });
      useTour.getState().pause();
    };
    const canvas = map.getCanvasContainer();
    const events = ['mousedown', 'touchstart', 'wheel'] as const;
    events.forEach((e) => canvas.addEventListener(e, take, { passive: true }));

    // Выбор дня или места в разделах ставит поездку на паузу, но не сбрасывает её.
    const unwatch = useStore.subscribe((s, before) => {
      const chosen = (s.selection && s.selection !== before.selection) || (s.selectedDay !== null && s.selectedDay !== before.selectedDay);
      if (chosen) take();
    });

    return () => {
      unwatch();
      cancelAnimationFrame(frame);
      marker.remove();
      name.remove();
      events.forEach((e) => canvas.removeEventListener(e, take));
      driven.setData(collection([]));
      dots.setData(collection([]));
      map.easeTo({ bearing: 0, pitch: 45, padding: { top: 0, left: 0, right: 0, bottom: 0 }, duration: 800 });
      useStore.getState().set({ mapMode: previousMode });
    };
  }, [map, active, timeline]);
}
