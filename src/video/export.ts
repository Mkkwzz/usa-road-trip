import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, getFirstEncodableVideoCodec } from 'mediabunny';
import { drawFrame, H, loadFonts, W, type Plan } from './compose';

export const canExport = () => typeof VideoEncoder !== 'undefined';

/** Рисует ролик кадр за кадром и пишет MP4. Время идёт по кадрам, а не по часам, поэтому медленный компьютер ролик не портит. */
export async function exportMp4(plan: Plan, onProgress: (ratio: number) => void, signal?: AbortSignal, fps = 30): Promise<Blob> {
  if (!canExport()) throw new Error('Этот браузер не умеет кодировать видео. Откройте сайт в Chrome, Edge или Safari последней версии.');
  const format = new Mp4OutputFormat();
  const codec = await getFirstEncodableVideoCodec(format.getSupportedVideoCodecs(), { width: W, height: H });
  if (!codec) throw new Error('Браузер не поддерживает кодирование MP4 в таком размере. Попробуйте Chrome на компьютере.');

  await loadFonts();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const output = new Output({ format, target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec, quality: new Quality({ bitrate: 8_000_000 }) });
  output.addVideoTrack(source, { frameRate: fps });
  await output.start();

  const frames = Math.ceil(plan.duration * fps);
  for (let i = 0; i < frames; i++) {
    if (signal?.aborted) {
      await output.cancel();
      throw new DOMException('Отменено', 'AbortError');
    }
    drawFrame(ctx, plan, i / fps);
    await source.add(i / fps, 1 / fps);
    if (i % 6 === 0) {
      onProgress(i / frames);
      await new Promise((r) => setTimeout(r));
    }
  }
  await output.finalize();
  onProgress(1);
  return new Blob([(output.target as BufferTarget).buffer!], { type: 'video/mp4' });
}
