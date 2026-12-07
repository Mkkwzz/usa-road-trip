// Загружает фото заранее. Воспроизведение никогда не ждёт результата.
const status = new Map<string, 'loading' | 'ok' | 'bad'>();

export const isBad = (url: string) => status.get(url) === 'bad';
export const markBad = (url: string) => status.set(url, 'bad');

export function preload(url: string): void {
  if (status.has(url) && status.get(url) !== 'bad') return;
  status.set(url, 'loading');
  const image = new Image();
  const timer = window.setTimeout(() => status.set(url, 'bad'), 12000);
  image.onload = () => {
    window.clearTimeout(timer);
    status.set(url, 'ok');
  };
  image.onerror = () => {
    window.clearTimeout(timer);
    status.set(url, 'bad');
  };
  image.src = url;
}
