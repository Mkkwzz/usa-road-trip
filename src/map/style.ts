import type { StyleSpecification } from 'maplibre-gl';
import { statesGeo } from '../services/states';
import type { MapMode } from '../store';

const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const empty = { type: 'FeatureCollection' as const, features: [] };

const raster = (tiles: string, attribution: string, maxzoom: number) => ({
  type: 'raster' as const, tiles: [tiles], tileSize: 256, maxzoom, attribution,
});
const dem = () => ({ type: 'raster-dem' as const, tiles: [DEM], tileSize: 256, maxzoom: 13, encoding: 'terrarium' as const, attribution: 'Рельеф: AWS Terrain Tiles' });
const rounded = { 'line-cap': 'round' as const, 'line-join': 'round' as const };

/** Один стиль на все режимы: переключается только видимость слоёв. */
export const mapStyle: StyleSpecification = {
  version: 8,
  projection: { type: 'globe' },
  sky: {
    'sky-color': '#6f9bc9', 'horizon-color': '#e7d9c3', 'fog-color': '#c9d3da',
    'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.7,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 6, 0.4, 9, 0],
  },
  sources: {
    satellite: raster(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, 'Снимки © Esri, Maxar, Earthstar Geographics', 18),
    labels: raster(`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, 'Подписи © Esri', 18),
    topo: raster('https://tile.opentopomap.org/{z}/{x}/{y}.png', '© OpenTopoMap (CC-BY-SA), © участники OpenStreetMap', 16),
    streets: raster('https://tile.openstreetmap.org/{z}/{x}/{y}.png', '© участники OpenStreetMap', 19),
    dem: dem(),
    shade: dem(),
    states: { type: 'geojson', data: statesGeo },
    route: { type: 'geojson', data: empty },
    flight: { type: 'geojson', data: empty },
    detour: { type: 'geojson', data: empty },
    driven: { type: 'geojson', data: empty },
    'tour-stops': { type: 'geojson', data: empty },
  },
  layers: [
    { id: 'back', type: 'background', paint: { 'background-color': '#1b2a38' } },
    { id: 'satellite', type: 'raster', source: 'satellite' },
    { id: 'topo', type: 'raster', source: 'topo', layout: { visibility: 'none' } },
    { id: 'streets', type: 'raster', source: 'streets', layout: { visibility: 'none' } },
    { id: 'shade', type: 'hillshade', source: 'shade', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#2c2416' } },
    { id: 'labels', type: 'raster', source: 'labels' },
    { id: 'states-fog', type: 'fill', source: 'states', paint: { 'fill-color': '#0d151d', 'fill-opacity': 0.46 } },
    { id: 'states-visited', type: 'fill', source: 'states', filter: ['in', ['get', 'name'], ['literal', []]], paint: { 'fill-color': '#8db596', 'fill-opacity': 0.16 } },
    { id: 'states-edge', type: 'line', source: 'states', filter: ['in', ['get', 'name'], ['literal', []]], paint: { 'line-color': '#8db596', 'line-width': 2.5 } },
    { id: 'states-line', type: 'line', source: 'states', paint: { 'line-color': '#f2f0e9', 'line-opacity': 0.35, 'line-width': 0.8 } },
    { id: 'flight', type: 'line', source: 'flight', paint: { 'line-color': '#f2f0e9', 'line-width': 1.6, 'line-dasharray': [2, 3], 'line-opacity': 0.8 } },
    { id: 'route-casing', type: 'line', source: 'route', layout: rounded, paint: { 'line-color': '#14202b', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 4.5, 12, 11], 'line-opacity': ['case', ['get', 'dim'], 0.25, 0.85] } },
    { id: 'route', type: 'line', source: 'route', layout: rounded, paint: { 'line-color': ['case', ['get', 'done'], '#8db596', '#f2b705'], 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2.4, 12, 6], 'line-opacity': ['case', ['get', 'dim'], 0.35, 1] } },
    { id: 'route-flow', type: 'line', source: 'route', filter: ['!', ['get', 'dim']], paint: { 'line-color': '#fffdf4', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1, 12, 2.5], 'line-dasharray': [0, 4, 3] } },
    { id: 'driven', type: 'line', source: 'driven', layout: rounded, paint: { 'line-color': '#ff8a3d', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 3.5, 12, 8] } },
    { id: 'tour-stops', type: 'circle', source: 'tour-stops', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 3, 12, 7], 'circle-color': ['case', ['get', 'passed'], '#ff8a3d', '#f2f0e9'], 'circle-stroke-width': 2, 'circle-stroke-color': '#14202b' } },
    { id: 'detour', type: 'line', source: 'detour', layout: rounded, paint: { 'line-color': '#7fb4ee', 'line-width': 4, 'line-dasharray': [1, 1.6] } },
  ],
};

export const BASE_LAYERS: Record<MapMode, string[]> = {
  satellite: ['satellite', 'labels'],
  terrain: ['topo', 'shade'],
  streets: ['streets'],
  '3d': ['satellite', 'labels'],
};

// Кадры пунктира, создающие движение вдоль маршрута.
export const DASHES: number[][] = [
  [0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0],
  [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5],
];
