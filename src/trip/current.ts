// Текущая поездка. Остальной код читает данные через STOPS, DAYS и функции из data/*.
// Это «живые» привязки модуля: после setCurrentTrip все импортёры сразу видят новую поездку.
// Объект поездки никогда не меняется на месте, при правке создаётся новый.
import { create } from 'zustand';
import type { Trip, TripDay, TripStop } from './model';

export const EMPTY_TRIP: Trip = {
  id: '', name: '', subtitle: '', start: '', people: 1, mpg: 25,
  stops: {}, days: [], alternatives: [], flights: [], extras: { climate: {}, fuel: {} }, createdAt: 0,
};

export interface Park {
  id: string;
  name: string;
  state: string;
}

export let current: Trip = EMPTY_TRIP;
export let STOPS: Record<string, TripStop> = EMPTY_TRIP.stops;
export let DAYS: TripDay[] = EMPTY_TRIP.days;
export let PARKS: Park[] = [];

/** Счётчик смен поездки: по нему экраны понимают, что данные устарели. */
export const useTripRev = create<{ rev: number }>()(() => ({ rev: 0 }));

export const hasTrip = () => current.id !== '';

export function parksOf(trip: Trip): Park[] {
  const seen = new Map<string, Park>();
  for (const stop of Object.values(trip.stops)) {
    if (stop.park && !seen.has(stop.park)) seen.set(stop.park, { id: stop.park, name: stop.park, state: stop.state });
  }
  return [...seen.values()];
}

export function setCurrentTrip(trip: Trip) {
  current = trip;
  STOPS = trip.stops;
  DAYS = trip.days;
  PARKS = parksOf(trip);
  useTripRev.setState((s) => ({ rev: s.rev + 1 }));
}
