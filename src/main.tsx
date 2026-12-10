import '@fontsource-variable/golos-text';
import '@fontsource-variable/overpass';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { useJournal } from './journal';
import { useStore } from './store';
import { EMPTY_TRIP, setCurrentTrip } from './trip/current';
import { resolveTrip, useTrips } from './trip/registry';

// Сначала читаем сохранённые поездки, и только потом рисуем интерфейс.
async function boot() {
  await useTrips.getState().load();
  const { tripId } = useStore.getState();
  const trip = resolveTrip(tripId);
  setCurrentTrip(trip ?? EMPTY_TRIP);
  if (tripId && !trip) useStore.setState({ tripId: null });
  useJournal.getState().setTrip(trip ? tripId : null);
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void boot();
