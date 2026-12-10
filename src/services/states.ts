import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import atlas from 'us-atlas/states-10m.json';
import { STATE_NAMES } from '../trip/usstates';
import type { LngLat } from '../lib/geo';

type Props = { name: string };

const topology = atlas as unknown as Topology<{ states: GeometryCollection<Props> }>;

export const statesGeo = feature(topology, topology.objects.states) as unknown as FeatureCollection<Polygon | MultiPolygon, Props>;

function inRing([x, y]: LngLat, ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function stateAt(point: LngLat): string | undefined {
  const contains = (f: Feature<Polygon | MultiPolygon, Props>) => {
    const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    return polygons.some(([outer, ...holes]) => inRing(point, outer) && !holes.some((h) => inRing(point, h)));
  };
  return statesGeo.features.find(contains)?.properties.name;
}

export const stateNames = (codes: string[]) => codes.map((c) => STATE_NAMES[c]).filter(Boolean);
