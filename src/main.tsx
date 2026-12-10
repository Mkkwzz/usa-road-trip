import '@fontsource-variable/golos-text';
import '@fontsource-variable/overpass';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { setCurrentTrip } from './trip/current';
import { DEMO_TRIP } from './trip/demo';

setCurrentTrip(DEMO_TRIP);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
