import type { Feature, FeatureCollection, LineString } from 'geojson';
import { AttributionControl, Map as MapLibre, Marker, NavigationControl, ScaleControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { activeDays, coordsOf, fullLine, tripFlights, type ActiveDay } from '../data/route';
import { STOPS } from '../data/trip';
import { useJournal } from '../journal';
import { bounds, formatRanges as ranges, plural, type LngLat } from '../lib/geo';
import { stateNames } from '../services/states';
import { useTour } from '../tour/store';
import { current, useTripRev } from '../trip/current';
import { useDraft } from '../trip/draft';
import { useDirector } from '../tour/useDirector';
import { useCursor, useStore } from '../store';
import { BASE_LAYERS, DASHES, mapStyle } from './style';

setWorkerUrl(workerUrl);

const NO_PADDING = { top: 0, left: 0, right: 0, bottom: 0 };
const USA: [LngLat, LngLat] = [[-125, 24], [-66.5, 49.5]];
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function viewPadding() {
  const { panelOpen } = useStore.getState();
  if (window.innerWidth <= 800) return { top: 110, left: 30, right: 30, bottom: panelOpen ? Math.round(window.innerHeight * 0.5) : 90 };
  return { top: 90, left: panelOpen ? 440 : 60, right: 80, bottom: 170 };
}

const line = (coordinates: LngLat[], properties: Record<string, unknown> = {}): Feature<LineString> => ({
  type: 'Feature', properties, geometry: { type: 'LineString', coordinates },
});
const collection = (features: Feature<LineString>[]): FeatureCollection<LineString> => ({ type: 'FeatureCollection', features });

function markerElement(className: string, content: string, title: string, onClick: () => void) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `marker ${className}`;
  el.title = title;
  el.setAttribute('aria-label', title);
  const body = document.createElement('span');
  body.textContent = content;
  el.append(body);
  el.addEventListener('click', (event) => {
    event.stopPropagation();
    onClick();
  });
  return el;
}

export function MapView() {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [zoom, setZoom] = useState(3);
  const [failed, setFailed] = useState(false);

  const flags = { tiogaClosed: useStore((s) => s.tiogaClosed), skipDeathValley: useStore((s) => s.skipDeathValley) };
  const rev = useTripRev((s) => s.rev);
  const days = useMemo(() => activeDays(flags), [flags.tiogaClosed, flags.skipDeathValley, rev]);
  const mapMode = useStore((s) => s.mapMode);
  const selectedDay = useStore((s) => s.selectedDay);
  const selection = useStore((s) => s.selection);
  const detour = useStore((s) => s.detour);
  const results = useStore((s) => s.results);
  const favorites = useStore((s) => s.favorites);
  const added = useStore((s) => s.added);
  const customRoads = useStore((s) => s.customRoads);
  const visitedStops = useStore((s) => s.visitedStops);
  const doneDays = useStore((s) => s.doneDays);
  const touring = useTour((s) => s.active);
  const building = useStore((s) => s.tab === 'builder');
  const draftStops = useDraft((s) => s.stops);
  const draftRound = useDraft((s) => s.roundTrip);
  const fog = useStore((s) => s.fog);
  const panelOpen = useStore((s) => s.panelOpen);
  const entries = useJournal((s) => s.entries);

  useEffect(() => {
    let instance: MapLibre;
    try {
      instance = new MapLibre({
        container: container.current!,
        style: mapStyle,
        center: [-98, 39],
        zoom: 2.2,
        maxPitch: 75,
        attributionControl: false,
      });
    } catch {
      setFailed(true);
      return;
    }
    instance.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    instance.addControl(new NavigationControl({ visualizePitch: true }), 'bottom-right');
    instance.addControl(new ScaleControl({ unit: 'imperial' }), 'bottom-right');
    // Не ждём загрузки всех тайлов: на медленной сети маршрут и кнопки должны работать сразу.
    instance.once('style.load', () => {

      // Подпись источников по умолчанию свёрнута, чтобы не закрывать карту на телефоне.
      const credits = container.current?.querySelector('.maplibregl-ctrl-attrib');
      credits?.classList.remove('maplibregl-compact-show');
      credits?.removeAttribute('open');
      setMap(instance);
    });
    instance.on('zoomend', () => setZoom(Math.round(instance.getZoom() * 2) / 2));
    instance.on('click', (e) => {
      // Во время воспроизведения клик по карте только ставит на паузу.
      const draft = useDraft.getState();
      if (draft.picking) {
        void draft.addAt([e.lngLat.lng, e.lngLat.lat]);
        return;
      }
      const tour = useTour.getState();
      if (tour.active && !tour.panels) return;
      useStore.getState().select({ coords: [e.lngLat.lng, e.lngLat.lat] });
    });
    if (import.meta.env.DEV) (window as unknown as { map: MapLibre }).map = instance;
    return () => instance.remove();
  }, []);

  // Режим карты.
  useEffect(() => {
    if (!map) return;
    const visible = new Set(BASE_LAYERS[mapMode]);
    for (const id of ['satellite', 'topo', 'streets', 'shade', 'labels']) {
      map.setLayoutProperty(id, 'visibility', visible.has(id) ? 'visible' : 'none');
    }
    const is3d = mapMode === '3d';
    map.setTerrain(is3d ? { source: 'dem', exaggeration: 1.4 } : null);
    if (!useTour.getState().active) {
      const pitch = is3d && map.getZoom() > 5 ? 60 : 0;
      if (Math.abs(map.getPitch() - pitch) > 1) map.easeTo({ pitch, duration: 900 });
    }
  }, [map, mapMode]);

  // Линии маршрута.
  useEffect(() => {
    if (!map) return;
    const features = days.map((day) =>
      line(customRoads[day.n]?.line ?? day.drive.line, {
        day: day.n,
        dim: selectedDay !== null && selectedDay !== day.n,
        done: doneDays.includes(day.n),
      }),
    );
    // Выбранный день рисуется последним, поверх остальных.
    features.sort((a, b) => Number(!a.properties!.dim) - Number(!b.properties!.dim));
    (map.getSource('route') as GeoJSONSource).setData(collection(features));
  }, [map, days, customRoads, selectedDay, doneDays]);

  useEffect(() => {
    if (!map) return;
    (map.getSource('detour') as GeoJSONSource).setData(collection(detour ? [line(detour.line)] : []));
  }, [map, detour]);

  // Туман: открыты только штаты с подтверждёнными отметками.
  useEffect(() => {
    if (!map) return;
    const names = stateNames([...new Set(visitedStops.map((id) => STOPS[id]?.state).filter(Boolean))]);
    map.setFilter('states-visited', ['in', ['get', 'name'], ['literal', names]]);
    map.setFilter('states-edge', ['in', ['get', 'name'], ['literal', names]]);
    map.setFilter('states-fog', ['!', ['in', ['get', 'name'], ['literal', names]]]);
    map.setLayoutProperty('states-fog', 'visibility', fog && !touring ? 'visible' : 'none');
  }, [map, visitedStops, fog, touring]);

  // Бегущий пунктир.
  useEffect(() => {
    if (!map || reducedMotion()) return;
    let step = 0;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      step = (step + 1) % DASHES.length;
      map.setPaintProperty('route-flow', 'line-dasharray', DASHES[step]);
    }, 90);
    return () => window.clearInterval(timer);
  }, [map]);

  // Маркеры.
  const wide = zoom >= 7.5;
  const far = zoom < 4.5;
  const showRoute = useRef(() => {});
  useEffect(() => {
    if (!map) return;
    if (touring) return;
    const { select, selectDay } = useStore.getState();
    const markers: Marker[] = [];
    if (building) {
      draftStops.forEach((s, i) => {
        const el = markerElement('draft', String(i + 1), s.name, () => {});
        markers.push(new Marker({ element: el }).setLngLat(s.coords).addTo(map));
      });
      return () => markers.forEach((m) => m.remove());
    }
    const add = (el: HTMLElement, at: LngLat, anchor: 'center' | 'bottom' = 'center') =>
      markers.push(new Marker({ element: el, anchor }).setLngLat(at).addTo(map));
    const stopMarker = (id: string, label: boolean) => {
      const stop = STOPS[id];
      const el = markerElement(
        `stop ${visitedStops.includes(id) ? 'visited' : ''} ${label ? 'labelled' : ''} ${selection?.stopId === id ? 'active' : ''}`,
        label ? stop.name : '',
        stop.name,
        () => select({ coords: coordsOf(id), name: stop.name, stopId: id }),
      );
      add(el, coordsOf(id));
    };

    const day: ActiveDay | undefined = days.find((d) => d.n === selectedDay);
    if (day) {
      for (const id of new Set(day.stops)) stopMarker(id, true);
    } else if (!days.length) {
      // Поездки нет: на карте только США.
    } else if (far) {
      // Издалека щиты слипаются, поэтому показываем один на весь маршрут.
      add(markerElement('shield', plural(days.length, 'день', 'дня', 'дней'), 'Показать весь маршрут', () => showRoute.current()), coordsOf(days[0].stops[0]), 'bottom');
    } else if (wide) {
      for (const id of new Set(days.flatMap((d) => d.stops))) stopMarker(id, zoom >= 9.5);
    } else {
      // Обзор: щиты с номерами дней в местах ночёвок.
      const nights = new Map<string, number[]>();
      for (const d of days) {
        if (d.nightAt) nights.set(d.nightAt, [...(nights.get(d.nightAt) ?? []), d.n]);
      }
      for (const [id, numbers] of nights) {
        const label = ranges(numbers);
        const title = `${STOPS[id].name}: дни ${numbers.join(', ')}`;
        add(markerElement('shield', label, title, () => selectDay(numbers[0])), coordsOf(id), 'bottom');
      }
    }

    for (const p of favorites) add(markerElement('favorite', '★', p.name, () => select({ coords: p.coords, name: p.name, place: p })), p.coords);
    for (const p of Object.values(added).flat()) add(markerElement('added', '+', p.name, () => select({ coords: p.coords, name: p.name, place: p })), p.coords);
    for (const p of results) add(markerElement(`result ${selection?.place?.id === p.id ? 'active' : ''}`, '', p.name, () => useStore.getState().set({ selection: { coords: p.coords, name: p.name, place: p }, detour: null })), p.coords);
    for (const e of entries) {
      if (e.coords) add(markerElement('memory', '✎', e.title, () => useStore.getState().set({ tab: 'journal', panelOpen: true })), e.coords);
    }
    if (selection && !selection.stopId) add(markerElement('pin', '', selection.name ?? 'Выбранная точка', () => {}), selection.coords, 'bottom');
    return () => markers.forEach((m) => m.remove());
  }, [map, days, selectedDay, selection, results, favorites, added, entries, visitedStops, touring, building, draftStops, far, wide, zoom >= 9.5]);

  // Положение на профиле высот: один маркер, который только перемещается.
  useEffect(() => {
    if (!map) return;
    const el = document.createElement('div');
    el.className = 'cursor-dot';
    const marker = new Marker({ element: el }).setLngLat([0, 0]);
    const unsubscribe = useCursor.subscribe(({ at }) => (at ? marker.setLngLat(at).addTo(map) : marker.remove()));
    return () => {
      unsubscribe();
      marker.remove();
    };
  }, [map]);

  // Камера: выбранный день.
  useEffect(() => {
    if (!map || selectedDay === null) return;
    const day = days.find((d) => d.n === selectedDay)!;
    map.setPadding(NO_PADDING);
    map.fitBounds(bounds(day.drive.line), {
      padding: viewPadding(),
      pitch: useStore.getState().mapMode === '3d' ? 55 : 0,
      maxZoom: 13,
      duration: 2000,
    });
  }, [map, selectedDay, days]);

  // Камера: выбранная точка.
  useEffect(() => {
    if (!map || !selection) return;
    const padding = viewPadding();
    const target = Math.max(map.getZoom(), selection.stopId || selection.place ? 12 : map.getZoom());
    if (selection.stopId || selection.place) {
      map.flyTo({ center: selection.coords, zoom: Math.min(target, 13), pitch: useStore.getState().mapMode === '3d' ? 62 : 0, padding, duration: 2200 });
    }
  }, [map, selection?.coords[0], selection?.coords[1]]);

  useEffect(() => {
    if (!map || !detour) return;
    map.setPadding(NO_PADDING);
    map.fitBounds(bounds(detour.line), { padding: viewPadding(), maxZoom: 13, duration: 1400 });
  }, [map, detour, panelOpen]);

  // Пока открыт конструктор, показываем ломаную между остановками и подгоняем карту.
  useEffect(() => {
    if (!map) return;
    const pts = draftStops.map((s) => s.coords);
    if (draftRound && pts.length > 1) pts.push(pts[0]);
    (map.getSource('detour') as GeoJSONSource).setData(collection(building && pts.length > 1 ? [line(pts)] : []));
    if (building && pts.length > 0) {
      map.setPadding({ top: 0, left: 0, right: 0, bottom: 0 });
      if (pts.length === 1) map.flyTo({ center: pts[0], zoom: Math.max(map.getZoom(), 7), padding: viewPadding(), duration: 1200 });
      else map.fitBounds(bounds(pts), { padding: viewPadding(), maxZoom: 9, duration: 1200 });
    }
  }, [map, building, draftStops.length, draftRound]);

  // Поездку сменили или сохранили: перелёты и камера.
  const fitted = useRef<string | null>(null);
  useEffect(() => {
    if (!map) return;
    (map.getSource('flight') as GeoJSONSource).setData(collection(tripFlights().map((arc) => line(arc))));
    const shape = `${current.id}:${days.map((d) => d.drive.miles).join(',')}`;
    const sameTrip = fitted.current === shape;
    fitted.current = shape;
    if (sameTrip) return;
    const route = fullLine(days);
    map.setPadding({ top: 0, left: 0, right: 0, bottom: 0 });
    map.fitBounds(route.length > 1 ? bounds(route) : USA, { padding: viewPadding(), pitch: 0, bearing: 0, duration: reducedMotion() ? 0 : 2400 });
  }, [map, rev]);

  useDirector(map);

  const overview = () => {
    useStore.getState().selectDay(null);
    map?.setPadding(NO_PADDING);
    map?.fitBounds(bounds(fullLine(days)), { padding: viewPadding(), pitch: mapMode === '3d' ? 40 : 0, bearing: 0, duration: 2000 });
  };
  showRoute.current = overview;
  const wholeUsa = () => {
    useStore.getState().selectDay(null);
    map?.setPadding(NO_PADDING);
    map?.fitBounds(USA, { padding: viewPadding(), pitch: 0, bearing: 0, duration: 1800 });
  };

  return (
    <>
      <div ref={container} className="map" />
      {failed && <p className="map-failed">Карте нужен WebGL. Включите аппаратное ускорение в настройках браузера и обновите страницу.</p>}
      <div className="view-buttons">
        <button type="button" aria-pressed={fog} title="Приглушить штаты, где вы ещё не были" onClick={() => useStore.getState().set({ fog: !fog })}>Туман</button>
        <button type="button" onClick={overview}>Весь маршрут</button>
        <button type="button" onClick={wholeUsa}>Все США</button>
      </div>
    </>
  );
}
