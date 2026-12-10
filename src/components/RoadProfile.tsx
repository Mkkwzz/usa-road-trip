import { useMemo, useState, type MouseEvent } from 'react';
import { activeDays } from '../data/route';
import { cumulative, type LngLat } from '../lib/geo';
import { useCursor, useStore } from '../store';

const sample = <T,>(list: T[], n: number): T[] => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]));

const W = 1000;
const H = 70;

/** Профиль высот всей поездки: он же шкала дней. */
export function RoadProfile() {
  const tiogaClosed = useStore((s) => s.tiogaClosed);
  const skipDeathValley = useStore((s) => s.skipDeathValley);
  const selectedDay = useStore((s) => s.selectedDay);
  const doneDays = useStore((s) => s.doneDays);
  const { set, selectDay } = useStore.getState();
  const [hover, setHover] = useState<{ x: number; text: string } | null>(null);

  const model = useMemo(() => {
    const days = activeDays({ tiogaClosed, skipDeathValley });
    const samples: { mile: number; height: number; day: number; at: LngLat }[] = [];
    let offset = 0;
    const segments = days.map((day) => {
      // Без данных о высотах рисуем ровную полосу по линии дороги: шкала дней остаётся рабочей.
      const profile = day.drive.profile.length ? day.drive.profile : sample(day.drive.line, 12).map(([lng, lat]) => [lng, lat, 0] as [number, number, number]);
      const points = profile.map(([lng, lat]) => [lng, lat] as LngLat);
      const dist = cumulative(points);
      const length = dist[dist.length - 1];
      // Длину по выборке растягиваем до реального пробега дня.
      const k = day.drive.miles / (length || 1);
      const own = profile.map(([lng, lat, h], i) => ({ mile: offset + dist[i] * k, height: h, day: day.n, at: [lng, lat] as LngLat }));
      samples.push(...own);
      const start = offset;
      offset += day.drive.miles;
      return { day: day.n, start, end: offset, own };
    });
    const total = offset;
    const hasHeights = days.some((d) => d.drive.profile.length > 0);
    const min = hasHeights ? Math.min(...samples.map((s) => s.height)) : 0;
    const max = hasHeights ? Math.max(...samples.map((s) => s.height)) : 1;
    const x = (mile: number) => (mile / total) * W;
    const y = (h: number) => H - 4 - ((h - min) / (max - min || 1)) * (H - 10);
    const paths = segments.map((s) => ({
      ...s,
      area: `M${x(s.start)},${H} ${s.own.map((p) => `L${x(p.mile).toFixed(1)},${y(p.height).toFixed(1)}`).join(' ')} L${x(s.end)},${H}Z`,
    }));
    return { samples, paths, total, min, max, x, hasHeights };
  }, [tiogaClosed, skipDeathValley]);

  const sampleAt = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const mile = ((event.clientX - box.left) / box.width) * model.total;
    return model.samples.reduce((best, s) => (Math.abs(s.mile - mile) < Math.abs(best.mile - mile) ? s : best));
  };

  const shown = model.paths.find((p) => p.day === selectedDay);

  return (
    <section className="profile" aria-label="Профиль высот маршрута">
      <div className="profile-chart">
        <div className="profile-caption" aria-live="polite">
          <span>
            {hover?.text ??
              (shown
                ? `День ${shown.day}: ${Math.round(shown.end - shown.start)} миль`
                : `${Math.round(model.total).toLocaleString('ru')} миль по дорогам${model.hasHeights ? `, от ${model.min} до ${model.max.toLocaleString('ru')} м` : ', высоты недоступны'}`)}
          </span>
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          onPointerMove={(e) => {
            const s = sampleAt(e);
            setHover({ x: model.x(s.mile), text: `День ${s.day}, миля ${Math.round(s.mile)}, высота ${s.height.toLocaleString('ru')} м` });
            useCursor.setState({ at: s.at });
          }}
          onPointerLeave={() => {
            setHover(null);
            useCursor.setState({ at: null });
          }}
          onClick={(e) => selectDay(sampleAt(e).day)}
        >
          {model.paths.map((p) => (
            <path key={p.day} d={p.area} className={`${p.day % 2 ? 'odd' : ''} ${doneDays.includes(p.day) ? 'done' : ''} ${selectedDay === p.day ? 'active' : ''}`} />
          ))}
          {hover && <line x1={hover.x} x2={hover.x} y1={0} y2={H} />}
        </svg>
      </div>
    </section>
  );
}
