import { useEffect, useMemo, useRef, useState } from 'react';
import { useJournal } from '../journal';
import { current } from '../trip/current';
import { useGroup } from '../group/store';
import { groupConfigured } from '../group/config';
import { createPlan, drawFrame, drawStoryCard, H, loadBitmap, loadFonts, W, type Plan, type Scene } from '../video/compose';
import { canExport, exportMp4 } from '../video/export';
import { baseTimeline, evenly, fitCount, groupCandidates, mineCandidates, planCandidates, type Candidate } from '../video/scenes';

type Source = 'plan' | 'mine' | 'group';

const save = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

async function loadAll(list: Candidate[], onStep: () => void): Promise<Scene[]> {
  const out: Scene[] = new Array(list.length);
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const i = next++;
      const c = list[i];
      out[i] = { id: c.id, title: c.title, subtitle: c.subtitle, caption: c.caption, credit: c.credit, coords: c.coords, mile: c.mile, day: c.day, image: await loadBitmap(c.source) };
      onStep();
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return out;
}

export function VideoTab() {
  const entries = useJournal((s) => s.entries);
  const group = useGroup();
  const timeline = useMemo(baseTimeline, []);
  const [source, setSource] = useState<Source>('plan');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [seconds, setSeconds] = useState(2.8);
  const [title, setTitle] = useState(current.name);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [ratio, setRatio] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const abort = useRef<AbortController | null>(null);
  const bitmaps = useRef<ImageBitmap[]>([]);

  const candidates = useMemo(() => {
    if (source === 'plan') return planCandidates(timeline);
    if (source === 'mine') return mineCandidates(timeline, entries);
    return groupCandidates(timeline, group.photos, group.members);
  }, [source, timeline, entries, group.photos, group.members]);

  // При смене источника выбираем «рилс» по умолчанию.
  useEffect(() => {
    setPicked(new Set(evenly(candidates, fitCount(60, seconds)).map((c) => c.id)));
    setPlan(null);
  }, [candidates]);

  useEffect(() => () => {
    abort.current?.abort();
    bitmaps.current.forEach((b) => b.close());
  }, []);

  const chosen = candidates.filter((c) => picked.has(c.id));
  const estimate = 2.6 + 4.5 + chosen.length * (1.2 + seconds);
  const preset = (target: number) => setPicked(new Set(evenly(candidates, fitCount(target, seconds)).map((c) => c.id)));
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (!n.delete(id)) n.add(id); return n; });

  const build = async () => {
    setStatus('Загружаю фото…');
    setPlan(null);
    bitmaps.current.forEach((b) => b.close());
    let done = 0;
    await loadFonts();
    const scenes = await loadAll(chosen, () => setStatus(`Загружаю фото: ${++done} из ${chosen.length}`));
    bitmaps.current = scenes.flatMap((s) => (s.image ? [s.image] : []));
    const failed = scenes.filter((s) => !s.image).length;
    // Кадры без фото пропускаем, иначе в ролике будут пустые карточки.
    const usable = scenes.filter((s) => s.image);
    if (!usable.length) {
      setStatus('Ни одно фото не загрузилось. Проверьте интернет и попробуйте ещё раз.');
      return;
    }
    const miles = source === 'plan' ? timeline.total : Math.max(...usable.map((s) => s.mile));
    const states = [...new Set(timeline.states.map((s) => s.name))];
    setPlan(createPlan({ title, subtitle: 'Road trip', line: timeline.line, dist: timeline.dist, total: timeline.total, scenes: usable, stats: { miles, states }, sceneSeconds: seconds }));
    setTime(0);
    setStatus(failed ? `Не загрузилось фото: ${failed}. Они пропущены.` : null);
  };

  // Предпросмотр: рисуем кадр по текущему времени, а при воспроизведении двигаем время.
  useEffect(() => {
    const c = canvas.current;
    if (!c || !plan) return;
    drawFrame(c.getContext('2d')!, plan, time);
  }, [plan, time]);

  useEffect(() => {
    if (!playing || !plan) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setTime((t) => {
        const next = t + dt;
        if (next >= plan.duration) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, plan]);

  const renderVideo = async () => {
    if (!plan) return;
    setPlaying(false);
    abort.current = new AbortController();
    setRatio(0);
    setStatus(null);
    try {
      const blob = await exportMp4(plan, setRatio, abort.current.signal);
      save(blob, `road-trip-${new Date().toLocaleDateString('sv')}.mp4`);
      setStatus(`Готово: ${(blob.size / 1048576).toFixed(1)} МБ. Файл скачан. Музыку добавьте уже в Instagram.`);
    } catch (e) {
      setStatus((e as Error).name === 'AbortError' ? 'Запись отменена.' : (e as Error).message);
    } finally {
      setRatio(null);
    }
  };

  const card = async (index: number, share: boolean) => {
    if (!plan) return;
    await loadFonts();
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    drawStoryCard(c.getContext('2d')!, plan, index);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92));
    if (!blob) {
      setStatus('Не получилось сохранить карточку: браузер не отдал картинку.');
      return;
    }
    const file = new File([blob], `story-${plan.scenes[index].title.replace(/[^\p{L}\p{N}]+/gu, '-')}.jpg`, { type: 'image/jpeg' });
    if (share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: plan.scenes[index].title }).catch(() => {});
    } else save(blob, file.name);
  };

  const groupReady = groupConfigured && !!group.user && !!group.activeId;

  return (
    <>
      <h2>Ролик и карточки</h2>
      <p className="lead">Собирает из фото и маршрута вертикальный ролик 9:16 для Instagram и карточки для сторис. Всё считается у вас в браузере, ничего не отправляется.</p>

      <div className="chips" role="group" aria-label="Откуда брать фото">
        <button type="button" aria-pressed={source === 'plan'} onClick={() => setSource('plan')}>Места маршрута</button>
        <button type="button" aria-pressed={source === 'mine'} onClick={() => setSource('mine')}>Мой дневник</button>
        <button type="button" aria-pressed={source === 'group'} disabled={!groupReady} title={groupReady ? '' : 'Войдите в группу'} onClick={() => setSource('group')}>Фото группы</button>
      </div>
      {source === 'mine' && candidates.length === 0 && <p className="hint">В дневнике нет записей с фото и местом. Добавьте запись, отметив точку на карте или фото с геометкой.</p>}
      {source === 'group' && candidates.length === 0 && <p className="hint">В группе нет фото с местом, которые разрешено использовать в роликах.</p>}

      <label className="search-line">Название ролика<input value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="fuel">
        <label>Секунд на остановку<input type="number" min={2} max={6} step={0.5} value={seconds} onChange={(e) => setSeconds(Math.max(2, Math.min(6, +e.target.value || 2.8)))} /></label>
        <div>
          <small>Длительность</small>
          <strong>{Math.round(estimate)} с{estimate > 90 ? ', для Reels длинновато' : ''}</strong>
        </div>
      </div>
      <div className="chips">
        <button type="button" onClick={() => preset(30)}>Сторис, около 30 с</button>
        <button type="button" onClick={() => preset(60)}>Reels, около 60 с</button>
        <button type="button" onClick={() => setPicked(new Set(candidates.map((c) => c.id)))}>Все</button>
      </div>

      <ul className="pick-list">
        {candidates.map((c) => (
          <li key={c.id}>
            <label>
              <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
              <img src={c.thumb} alt="" loading="lazy" />
              <span>{c.title}<small>{c.subtitle}</small></span>
            </label>
          </li>
        ))}
      </ul>

      <div className="actions">
        <button type="button" className="primary" disabled={!chosen.length || ratio !== null} onClick={build}>Собрать предпросмотр ({chosen.length})</button>
      </div>
      {status && <p className="tip" role="status">{status}</p>}

      {plan && (
        <section className="video-preview">
          <canvas ref={canvas} width={W} height={H} aria-label="Предпросмотр ролика" />
          <div className="video-controls">
            <button type="button" onClick={() => setPlaying((p) => !p)}>{playing ? 'Пауза' : 'Играть'}</button>
            <input type="range" min={0} max={plan.duration} step={0.05} value={time} aria-label="Время в ролике" onChange={(e) => { setPlaying(false); setTime(+e.target.value); }} />
            <span>{Math.floor(time)} / {Math.round(plan.duration)} с</span>
          </div>
          {canExport() ? (
            ratio === null ? (
              <button type="button" className="primary" onClick={renderVideo}>Записать MP4 для Instagram</button>
            ) : (
              <div>
                <progress max={1} value={ratio} aria-label="Запись ролика" />
                <p className="hint">Записываю: {Math.round(ratio * 100)}%. Не закрывайте вкладку.</p>
                <button type="button" onClick={() => abort.current?.abort()}>Отменить</button>
              </div>
            )
          ) : (
            <p className="warning">Этот браузер не умеет записывать видео. Откройте сайт в Chrome или Edge на компьютере.</p>
          )}
          <h3>Карточки для сторис</h3>
          <ul className="card-list">
            {plan.scenes.map((s, i) => (
              <li key={s.id}>
                <span>{s.title}</span>
                <span>
                  <button type="button" onClick={() => card(i, false)}>Скачать</button>
                  {typeof navigator.canShare === 'function' && <button type="button" onClick={() => card(i, true)}>Поделиться</button>}
                </span>
              </li>
            ))}
          </ul>
          <p className="hint">Музыку в готовый файл не вшиваем: защищённые треки могут заблокировать. Добавьте звук в приложении Instagram или возьмите трек со свободной лицензией.</p>
        </section>
      )}
    </>
  );
}
