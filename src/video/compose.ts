// Монтаж ролика и карточек: всё рисуется на 2D-холсте 1080×1920, поэтому кадр по времени
// получается одинаково и в предпросмотре, и при записи файла. Карта — собственная схема из границ штатов.
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { milesText, plural, pointAt, type LngLat } from '../lib/geo';
import { statesGeo } from '../services/states';

export const W = 1080;
export const H = 1920;

const DISPLAY = '"Overpass Variable", sans-serif';
const BODY = '"Golos Text Variable", system-ui, sans-serif';
const PAPER = '#f2f0e9';
const ORANGE = '#ff8a3d';

export interface Scene {
  id: string;
  title: string;
  subtitle: string;
  caption: string;
  credit: string;
  image: ImageBitmap | null;
  coords: LngLat;
  mile: number;
  day: number;
}

export interface PlanInput {
  title: string;
  subtitle: string;
  line: LngLat[];
  dist: number[];
  total: number;
  scenes: Scene[];
  stats: { miles: number; states: string[] };
  introSeconds?: number;
  legSeconds?: number;
  sceneSeconds?: number;
  outroSeconds?: number;
}

export interface Segment {
  kind: 'intro' | 'leg' | 'card' | 'outro';
  start: number;
  end: number;
  scene?: number;
}

export interface Plan extends Required<Omit<PlanInput, 'scenes' | 'stats'>> {
  scenes: Scene[];
  stats: PlanInput['stats'];
  segments: Segment[];
  duration: number;
  geo: Geo;
  mini: Geo;
}

interface Geo {
  rect: { x: number; y: number; w: number; h: number };
  project: (p: LngLat) => [number, number];
  pts: [number, number][];
  dist: number[];
  states: Path2D;
}

const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const ease = (t: number) => 1 - (1 - clamp(t)) ** 3;

export function buildSegments(input: Pick<PlanInput, 'scenes'> & { introSeconds: number; legSeconds: number; sceneSeconds: number; outroSeconds: number }): { segments: Segment[]; duration: number } {
  const segments: Segment[] = [];
  let t = 0;
  const push = (kind: Segment['kind'], seconds: number, scene?: number) => {
    segments.push({ kind, start: t, end: t + seconds, scene });
    t += seconds;
  };
  push('intro', input.introSeconds);
  input.scenes.forEach((_, i) => {
    push('leg', input.legSeconds, i);
    push('card', input.sceneSeconds, i);
  });
  push('outro', input.outroSeconds);
  return { segments, duration: t };
}

function makeGeo(line: LngLat[], dist: number[], rect: Geo['rect'], withStates: boolean): Geo {
  let [w, s, e, n] = [180, 90, -180, -90];
  for (const [x, y] of line) {
    w = Math.min(w, x);
    e = Math.max(e, x);
    s = Math.min(s, y);
    n = Math.max(n, y);
  }
  const k = Math.cos((((s + n) / 2) * Math.PI) / 180);
  const rangeX = Math.max(0.01, (e - w) * k);
  const rangeY = Math.max(0.01, n - s);
  const scale = Math.min(rect.w / rangeX, rect.h / rangeY);
  const ox = rect.x + (rect.w - rangeX * scale) / 2;
  const oy = rect.y + (rect.h - rangeY * scale) / 2;
  const project = ([x, y]: LngLat): [number, number] => [ox + (x - w) * k * scale, oy + (n - y) * scale];

  const states = new Path2D();
  if (withStates) {
    const pad = 3;
    for (const f of statesGeo.features as Feature<Polygon | MultiPolygon>[]) {
      const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (const rings of polygons) {
        const ring = rings[0];
        const near = ring.some(([x, y]) => x > w - pad && x < e + pad && y > s - pad && y < n + pad);
        if (!near) continue;
        ring.forEach(([x, y], i) => {
          const [px, py] = project([x, y]);
          if (i === 0) states.moveTo(px, py);
          else states.lineTo(px, py);
        });
        states.closePath();
      }
    }
  }
  return { rect, project, pts: line.map(project), dist, states };
}

export function createPlan(input: PlanInput): Plan {
  const timing = { introSeconds: input.introSeconds ?? 2.6, legSeconds: input.legSeconds ?? 1.2, sceneSeconds: input.sceneSeconds ?? 2.8, outroSeconds: input.outroSeconds ?? 4.5 };
  const { segments, duration } = buildSegments({ scenes: input.scenes, ...timing });
  return {
    ...input,
    ...timing,
    segments,
    duration,
    geo: makeGeo(input.line, input.dist, { x: 70, y: 560, w: 940, h: 820 }, true),
    mini: makeGeo(input.line, input.dist, { x: 84, y: 96, w: 300, h: 190 }, false),
  };
}

// Рисование ---------------------------------------------------------------------------

function pathTo(ctx: CanvasRenderingContext2D, geo: Geo, mile: number, from = 0) {
  ctx.beginPath();
  let started = false;
  for (let i = 0; i < geo.pts.length; i++) {
    if (geo.dist[i] < from) continue;
    if (geo.dist[i] > mile) break;
    const [x, y] = geo.pts[i];
    if (!started) {
      ctx.moveTo(x, y);
      started = true;
    } else ctx.lineTo(x, y);
  }
  return started;
}

function here(plan: Plan, geo: Geo, mile: number) {
  return geo.project(pointAt(plan.line, plan.dist, Math.min(plan.total, Math.max(0, mile))));
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

function background(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1b2b3a');
  g.addColorStop(1, '#0c141c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawPoster(ctx: CanvasRenderingContext2D, plan: Plan, mile: number, head: { kicker: string; title: string; subtitle: string }, reveal = 1) {
  background(ctx);
  const { geo } = plan;

  ctx.fillStyle = PAPER;
  ctx.globalAlpha = 0.75;
  ctx.font = `600 38px ${BODY}`;
  ctx.textAlign = 'left';
  ctx.fillText(head.kicker, 70, 150);
  ctx.globalAlpha = 1;
  ctx.font = `850 92px ${DISPLAY}`;
  fitText(ctx, head.title, W - 140, 2).forEach((line, i) => ctx.fillText(line, 70, 260 + i * 100));
  ctx.font = `500 42px ${BODY}`;
  ctx.globalAlpha = 0.8;
  ctx.fillText(head.subtitle, 70, 480);
  ctx.globalAlpha = 1;

  // Границы штатов
  ctx.save();
  ctx.beginPath();
  ctx.rect(geo.rect.x - 20, geo.rect.y - 20, geo.rect.w + 40, geo.rect.h + 40);
  ctx.clip();
  ctx.fillStyle = 'rgba(141,181,150,0.07)';
  ctx.fill(geo.states);
  ctx.strokeStyle = 'rgba(242,240,233,0.22)';
  ctx.lineWidth = 2;
  ctx.stroke(geo.states);
  ctx.restore();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Весь маршрут бледно
  pathTo(ctx, geo, plan.total);
  ctx.strokeStyle = 'rgba(242,240,233,0.22)';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Остановки
  plan.scenes.forEach((scene) => {
    const [x, y] = geo.project(scene.coords);
    const passed = scene.mile <= mile + 0.01;
    ctx.beginPath();
    ctx.arc(x, y, passed ? 12 : 9, 0, Math.PI * 2);
    ctx.fillStyle = passed ? ORANGE : 'rgba(242,240,233,0.55)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0c141c';
    ctx.stroke();
  });

  // Пройденная часть
  const upto = mile * reveal;
  if (pathTo(ctx, geo, upto)) {
    const [px, py] = here(plan, geo, upto);
    ctx.lineTo(px, py);
    ctx.strokeStyle = ORANGE;
    ctx.lineWidth = 11;
    ctx.shadowColor = 'rgba(255,138,61,0.6)';
    ctx.shadowBlur = 18;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  if (upto > 0 && upto < plan.total) {
    const [cx, cy] = here(plan, geo, upto);
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.fillStyle = '#f2b705';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = PAPER;
    ctx.stroke();
  }
}

function drawFooter(ctx: CanvasRenderingContext2D, plan: Plan, mile: number, line1: string, line2: string) {
  ctx.fillStyle = PAPER;
  ctx.font = `800 64px ${DISPLAY}`;
  ctx.textAlign = 'left';
  fitText(ctx, line1, W - 140, 2).forEach((l, i) => ctx.fillText(l, 70, 1500 + i * 72));
  ctx.font = `500 40px ${BODY}`;
  ctx.globalAlpha = 0.75;
  ctx.fillText(line2, 70, 1690);
  ctx.globalAlpha = 1;
  // Полоса прогресса
  ctx.fillStyle = 'rgba(242,240,233,0.2)';
  ctx.fillRect(70, 1780, W - 140, 8);
  ctx.fillStyle = ORANGE;
  ctx.fillRect(70, 1780, (W - 140) * clamp(mile / Math.max(1, plan.total)), 8);
}

function drawCover(ctx: CanvasRenderingContext2D, img: ImageBitmap, zoom: number, panX: number, panY: number) {
  const base = Math.max(W / img.width, H / img.height);
  const s = base * zoom;
  const dw = img.width * s;
  const dh = img.height * s;
  const x = (W - dw) / 2 + panX * (dw - W);
  const y = (H - dh) / 2 + panY * (dh - H);
  ctx.drawImage(img, x, y, dw, dh);
}

function drawPhotoScene(ctx: CanvasRenderingContext2D, plan: Plan, scene: Scene, index: number, local: number, length: number, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const progress = clamp(local / length);
  if (scene.image) {
    const dir = index % 2 ? 1 : -1;
    drawCover(ctx, scene.image, 1.04 + 0.08 * progress, dir * 0.4 * (progress - 0.5), 0.1 * (progress - 0.5));
  } else {
    background(ctx);
  }
  const shade = ctx.createLinearGradient(0, H * 0.45, 0, H);
  shade.addColorStop(0, 'rgba(8,13,18,0)');
  shade.addColorStop(1, 'rgba(8,13,18,0.88)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, H * 0.45, W, H * 0.55);
  const top = ctx.createLinearGradient(0, 0, 0, 380);
  top.addColorStop(0, 'rgba(8,13,18,0.6)');
  top.addColorStop(1, 'rgba(8,13,18,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, 380);

  // Мини-карта сверху
  const { mini } = plan;
  ctx.fillStyle = 'rgba(12,20,28,0.55)';
  ctx.beginPath();
  ctx.roundRect(mini.rect.x - 22, mini.rect.y - 22, mini.rect.w + 44, mini.rect.h + 44, 28);
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  pathTo(ctx, mini, plan.total);
  ctx.strokeStyle = 'rgba(242,240,233,0.35)';
  ctx.lineWidth = 4;
  ctx.stroke();
  if (pathTo(ctx, mini, scene.mile)) {
    ctx.strokeStyle = ORANGE;
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  const [mx, my] = here(plan, mini, scene.mile);
  ctx.beginPath();
  ctx.arc(mx, my, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#f2b705';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = PAPER;
  ctx.stroke();

  // Текст
  const rise = (1 - ease(local / 0.5)) * 40;
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'left';
  ctx.font = `600 40px ${BODY}`;
  ctx.globalAlpha = alpha * ease(local / 0.5) * 0.85;
  ctx.fillText(scene.subtitle, 70, 1450 + rise);
  ctx.globalAlpha = alpha * ease(local / 0.5);
  ctx.font = `850 104px ${DISPLAY}`;
  const titleLines = fitText(ctx, scene.title, W - 140, 2);
  titleLines.forEach((l, i) => ctx.fillText(l, 70, 1560 + i * 108 + rise));
  const after = 1560 + (titleLines.length - 1) * 108;
  if (scene.caption) {
    ctx.font = `500 42px ${BODY}`;
    ctx.globalAlpha = alpha * ease((local - 0.15) / 0.5) * 0.92;
    fitText(ctx, scene.caption, W - 140, 3).forEach((l, i) => ctx.fillText(l, 70, after + 78 + i * 56 + rise));
  }
  ctx.font = `500 26px ${BODY}`;
  ctx.globalAlpha = alpha * 0.6;
  ctx.fillText(scene.credit, 70, H - 56);
  ctx.restore();
}

function drawOutro(ctx: CanvasRenderingContext2D, plan: Plan, local: number) {
  drawPoster(ctx, plan, plan.total, { kicker: 'Итоги', title: 'Поездка завершена', subtitle: plan.title }, 1);
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'left';
  const photos = plan.scenes.filter((s) => s.image).slice(0, 10);
  const size = 180;
  const gap = 12;
  photos.forEach((scene, i) => {
    const col = i % 5;
    const row = Math.floor(i / 5);
    const x = 70 + col * (size + gap);
    const y = 1430 + row * (size + gap);
    const a = ease((local - 0.5 - i * 0.12) / 0.5);
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, 18);
    ctx.clip();
    const img = scene.image!;
    const s = Math.max(size / img.width, size / img.height);
    ctx.drawImage(img, x + (size - img.width * s) / 2, y + (size - img.height * s) / 2, img.width * s, img.height * s);
    ctx.restore();
  });
  ctx.globalAlpha = ease((local - 0.2) / 0.6);
  ctx.font = `700 46px ${DISPLAY}`;
  ctx.fillText(`${milesText(plan.stats.miles)} и ${plural(plan.scenes.length, 'остановка', 'остановки', 'остановок')}`, 70, 1812);
  ctx.font = `500 34px ${BODY}`;
  ctx.globalAlpha *= 0.75;
  ctx.fillText(plan.stats.states.join(', '), 70, 1862);
  ctx.globalAlpha = 1;
}

export function drawFrame(ctx: CanvasRenderingContext2D, plan: Plan, time: number) {
  const t = clamp(time, 0, Math.max(0, plan.duration - 0.001));
  const seg = plan.segments.find((s) => t < s.end) ?? plan.segments[plan.segments.length - 1];
  const local = t - seg.start;
  const length = seg.end - seg.start;
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;

  if (seg.kind === 'intro') {
    drawPoster(ctx, plan, 0, { kicker: plan.subtitle, title: plan.title, subtitle: `${plan.scenes.length} остановок` }, 1);
    drawFooter(ctx, plan, 0, 'Поехали', `${Math.round(plan.stats.miles).toLocaleString('ru')} миль впереди`);
    const fade = 1 - ease(local / 0.5);
    if (fade > 0) {
      ctx.fillStyle = `rgba(12,20,28,${fade})`;
      ctx.fillRect(0, 0, W, H);
    }
    return;
  }
  if (seg.kind === 'outro') {
    drawOutro(ctx, plan, local);
    return;
  }
  const index = seg.scene!;
  const scene = plan.scenes[index];
  const prev = index > 0 ? plan.scenes[index - 1].mile : 0;
  if (seg.kind === 'leg') {
    const mile = prev + (scene.mile - prev) * ease(local / length);
    drawPoster(ctx, plan, mile, { kicker: `День ${scene.day}`, title: plan.title, subtitle: scene.subtitle }, 1);
    drawFooter(ctx, plan, mile, `Едем: ${scene.title}`, `${Math.round(scene.mile - prev)} миль от прошлой остановки`);
    return;
  }
  drawPoster(ctx, plan, scene.mile, { kicker: `День ${scene.day}`, title: plan.title, subtitle: scene.subtitle }, 1);
  const alpha = Math.min(1, local / 0.3, (length - local) / 0.3);
  drawPhotoScene(ctx, plan, scene, index, local, length, clamp(alpha));
}

/** Статичная карточка для сторис: кадр из середины остановки. */
export function drawStoryCard(ctx: CanvasRenderingContext2D, plan: Plan, index: number) {
  const seg = plan.segments.find((s) => s.kind === 'card' && s.scene === index);
  if (!seg) return;
  drawFrame(ctx, plan, seg.start + (seg.end - seg.start) * 0.62);
}

// Изображения -----------------------------------------------------------------------------

export async function loadBitmap(source: string | Blob, timeout = 15000): Promise<ImageBitmap | null> {
  try {
    const blob = typeof source === 'string' ? await (await fetch(source, { mode: 'cors', signal: AbortSignal.timeout(timeout) })).blob() : source;
    // Уменьшаем при чтении: фото в 4000 пикселей в видео не нужны.
    return await createImageBitmap(blob, { resizeWidth: 1440, resizeQuality: 'high' }).catch(() => createImageBitmap(blob));
  } catch {
    return null;
  }
}

export async function loadFonts() {
  await Promise.all([`850 80px ${DISPLAY}`, `600 40px ${BODY}`, `500 40px ${BODY}`, `700 40px ${DISPLAY}`].map((f) => document.fonts.load(f, 'Абв Abc')));
}
