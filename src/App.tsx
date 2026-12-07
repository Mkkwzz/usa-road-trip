import { useEffect, useRef } from 'react';
import { ExploreTab } from './components/ExploreTab';
import { JournalTab } from './components/JournalTab';
import { PlanTab } from './components/PlanTab';
import { ProgressTab } from './components/ProgressTab';
import { RoadProfile } from './components/RoadProfile';
import { RouteTab } from './components/RouteTab';
import { Search } from './components/Search';
import { useJournal } from './journal';
import { MapView } from './map/MapView';
import { useStore, type MapMode, type Tab } from './store';
import { Cinema } from './tour/Cinema';
import { Lightbox } from './tour/Lightbox';
import { useTour } from './tour/store';

const TABS: { id: Tab; label: string; view: () => React.JSX.Element }[] = [
  { id: 'route', label: 'Маршрут', view: RouteTab },
  { id: 'explore', label: 'Места', view: ExploreTab },
  { id: 'progress', label: 'Паспорт', view: ProgressTab },
  { id: 'journal', label: 'Дневник', view: JournalTab },
  { id: 'plan', label: 'План', view: PlanTab },
];

const MODES: { id: MapMode; label: string }[] = [
  { id: 'satellite', label: 'Satellite' },
  { id: 'terrain', label: 'Terrain' },
  { id: 'streets', label: 'Streets' },
  { id: '3d', label: '3D' },
];

export function App() {
  const tab = useStore((s) => s.tab);
  const panelOpen = useStore((s) => s.panelOpen);
  const mapMode = useStore((s) => s.mapMode);
  const selectedDay = useStore((s) => s.selectedDay);
  const selected = useStore((s) => s.selection?.coords.join());
  const touring = useTour((s) => s.active);
  const panels = useTour((s) => s.panels);
  const { set, rebuildDay } = useStore.getState();
  const body = useRef<HTMLDivElement>(null);
  const View = TABS.find((t) => t.id === tab)!.view;

  useEffect(() => {
    void useJournal.getState().load();
    // Дороги со своими остановками не сохраняются, строим их заново.
    for (const [day, list] of Object.entries(useStore.getState().added)) if (list.length) void rebuildDay(+day);
  }, []);

  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [tab, selectedDay, selected]);

  return (
    <main className={['app', panelOpen && 'panel-open', touring && 'touring', touring && !panels && 'cinema'].filter(Boolean).join(' ')}>
      <MapView />
      <header>
        <h1>West Coast Road Trip <span>2027</span></h1>
        <Search />
      </header>
      <div className="modes" role="group" aria-label="Режим карты">
        {MODES.map((m) => (
          <button type="button" key={m.id} aria-pressed={mapMode === m.id} onClick={() => set({ mapMode: m.id })}>{m.label}</button>
        ))}
      </div>
      <aside className="panel">
        <nav aria-label="Разделы">
          {TABS.map((t) => (
            <button type="button" key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => set({ tab: t.id, panelOpen: true })}>{t.label}</button>
          ))}
          <button type="button" className="collapse" aria-expanded={panelOpen} aria-label={panelOpen ? 'Свернуть панель' : 'Развернуть панель'} onClick={() => set({ panelOpen: !panelOpen })}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" /></svg>
          </button>
        </nav>
        <div className="panel-body" ref={body} key={tab} hidden={!panelOpen}>
          <View />
        </div>
      </aside>
      <RoadProfile />
      {!touring && (
        <button type="button" className="drive-cta" lang="en" onClick={() => useTour.getState().start('plan', useStore.getState().selectedDay ?? undefined)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
          DRIVE MY ROUTE
          {selectedDay && <small lang="ru">с дня {selectedDay}</small>}
        </button>
      )}
      <Cinema />
      <Lightbox />
    </main>
  );
}
