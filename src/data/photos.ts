import { current } from '../trip/current';
import type { Photo } from '../trip/model';

export type { Photo };

export const photosOf = (stopId: string): Photo[] => current.stops[stopId]?.photos ?? [];
export const hasPhotos = (stopId: string) => photosOf(stopId).length > 0;
export const factOf = (stopId: string) => current.stops[stopId]?.fact ?? '';

export const creditOf = (p: Photo) => `Фото: ${p.author}, ${p.license}, Wikimedia Commons`;
