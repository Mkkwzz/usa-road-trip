// Совместимость: старые импорты читают из текущей поездки, а не из встроенных данных.
export type { StopKind, TripDay as Day, TripStop as Stop } from '../trip/model';
export { DAYS, PARKS, STOPS } from '../trip/current';
export { STATE_NAMES } from '../trip/usstates';

export type StateCode = string;
export type ParkId = string;
