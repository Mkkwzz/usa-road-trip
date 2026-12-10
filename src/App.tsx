import { lazy, Suspense, useEffect, useRef } from 'react';
import { ExploreTab } from './components/ExploreTab';
import { JournalTab } from './components/JournalTab';
import { PlanTab } from './components/PlanTab';
import { ProgressTab } from './components/ProgressTab';
import { RoadProfile } from './components/RoadProfile';
import { RouteTab } from './components/RouteTab';
import { Search } from './components/Search';
import { useJournal } from './journal';
import { MapView } from './map/MapView';
import { SplitTab } from './components/SplitTab';
import { WtFaq } from './components/WtFaq';
import { WtMoney } from './components/WtMoney';
import { TripsTab } from './components/TripsTab';
import { Welcome } from './components/Welcome';
import { WtStart } from './components/WtStart';
import { current, hasTrip, useTripRev } from './trip/current';
import { useStore, type MapMode, type Mode, type Tab } from './store';
import { Cinema } from './tour/Cinema';
import { Lightbox } from './tour/Lightbox';
import { useTour } from './tour/store';

// Тяжёлые разделы (видео, группы) подгружаются только при открытии.
const VideoTab = lazy(() => import('./components/VideoTab').then((m) => ({ default: m.VideoTab })));
const GroupPeople = lazy(() => import('./components/GroupPeople').then((m) => ({ default: m.GroupPeople })));
const TripBuilder = lazy(() => import('./components/TripBuilder').then((m) => ({ default: m.TripBuilder })));
const GroupShared = lazy(() => import('./components/GroupShared').then((m) => ({ default: m.GroupShared })));

const VIEWS: Record<Tab, React.ComponentType> = {
  route: RouteTab, explore: ExploreTab, progress: ProgressTab, journal: JournalTab, plan: PlanTab,
  wtstart: WtStart, wtmoney: WtMoney, wtfaq: WtFaq, split: SplitTab,
  people: GroupPeople, shared: GroupShared, video: VideoTab,
  trips: TripsTab, builder: TripBuilder,
};

// Вкладки, которых нет в строке вкладок, но которые принадлежат разделу.
const HIDDEN: Tab[] = ['trips', 'builder'];

const SECTIONS: { id: Mode; label: string; tabs: { id: Tab; label: string }[] }[] = [
  { id: 'trip', label: 'Поездка', tabs: [{ id: 'route', label: 'Маршрут' }, { id: 'explore', label: 'Места' }, { id: 'progress', label: 'Паспорт' }, { id: 'journal', label: 'Дневник' }, { id: 'plan', label: 'План' }] },
  { id: 'wt', label: 'WT', tabs: [{ id: 'wtstart', label: 'Старт' }, { id: 'wtmoney', label: 'Деньги' }, { id: 'wtfaq', label: 'Справка' }] },
  { id: 'group', label: 'Друзья', tabs: [{ id: 'people', label: 'Друзья' }, { id: 'shared', label: 'Фото' }, { id: 'video', label: 'Ролик' }, { id: 'split', label: 'Траты' }] },
];

const sectionOf = (tab: Tab) => SECTIONS.find((s) => s.tabs.some((t) => t.id === tab) || (s.id === 'trip' && HIDDEN.includes(tab)))!;

/** Вкладки, которым нужна выбранная поездка. */
const NEEDS_TRIP: Tab[] = ['route', 'explore', 'progress', 'journal', 'plan'];

const MODES: { id: MapMode; label: string }[] = [
  { id: 'satellite', label: 'Satellite' },
  { id: 'terrain', label: 'Terrain' },
  { id: 'streets', label: 'Streets' },
  { id: '3d', label: '3D' },
];

export function App() {
  const tab = useStore((s) => s.tab);
  const panelOpen = useStore((s) => s.panelOpen);
  const mode = useStore((s) => s.mode);
  const mapMode = useStore((s) => s.mapMode);
  const selectedDay = useStore((s) => s.selectedDay);
  const selected = useStore((s) => s.selection?.coords.join());
  const touring = useTour((s) => s.active);
  const panels = useTour((s) => s.panels);
  const { set, rebuildDay } = useStore.getState();
  const body = useRef<HTMLDivElement>(null);
  const section = sectionOf(tab);
  const rev = useTripRev((s) => s.rev);
  const trip = hasTrip();
  const View = NEEDS_TRIP.includes(tab) && !trip ? Welcome : VIEWS[tab];

  useEffect(() => {
    void useJournal.getState().load();
    // Дороги со своими остановками не сохраняются, строим их заново.
    for (const [day, list] of Object.entries(useStore.getState().added)) if (list.length) void rebuildDay(+day);
  }, []);

  // Если раздел открыли из другого места (например, нажатием на карту), переключаем и режим.
  useEffect(() => {
    if (section.id !== mode) set({ mode: section.id });
  }, [section.id, mode]);

  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [tab, selectedDay, selected]);

  return (
    <main className={['app', panelOpen && 'panel-open', touring && 'touring', touring && !panels && 'cinema'].filter(Boolean).join(' ')}>
      <MapView />
      <header>
        <h1>USA <span>Road Trip</span></h1>
        <Search />
      </header>
      <div className="modes" role="group" aria-label="Режим карты">
        {MODES.map((m) => (
          <button type="button" key={m.id} aria-pressed={mapMode === m.id} onClick={() => set({ mapMode: m.id })}>{m.label}</button>
        ))}
      </div>
      <aside className="panel">
        <div className="mode-switch" role="group" aria-label="Раздел сайта">
          {SECTIONS.map((s) => (
            <button type="button" key={s.id} aria-pressed={section.id === s.id} onClick={() => set({ mode: s.id, tab: s.tabs.some((t) => t.id === tab) ? tab : s.tabs[0].id, panelOpen: true })}>{s.label}</button>
          ))}
        </div>
        {section.id === 'trip' && (
          <button type="button" className="trip-bar" onClick={() => set({ tab: 'trips', panelOpen: true })}>
            <span>{trip ? current.name : 'Выбрать поездку'}</span>
            <small>Мои поездки</small>
          </button>
        )}
        <nav aria-label="Вкладки раздела">
          {section.tabs.map((t) => (
            <button type="button" key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => set({ tab: t.id, panelOpen: true })}>{t.label}</button>
          ))}
          <button type="button" className="collapse" aria-expanded={panelOpen} aria-label={panelOpen ? 'Свернуть панель' : 'Развернуть панель'} onClick={() => set({ panelOpen: !panelOpen })}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" /></svg>
          </button>
        </nav>
        <div className="panel-body" ref={body} key={`${tab}:${rev}`} hidden={!panelOpen}>
          <Suspense fallback={<p className="hint">Загружаю…</p>}>
            <View />
          </Suspense>
        </div>
      </aside>
      {trip && current.days.length > 0 && <RoadProfile key={rev} />}
      {!touring && trip && current.days.length > 0 && (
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
