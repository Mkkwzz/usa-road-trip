import { useEffect, useState } from 'react';
import type { Entry } from '../journal';
import { contentOf, useTour, type Shot } from '../tour/store';

const small = (url: string) => url.replace(/\/1280px-/, '/330px-');

/** Лента фото мест: первый кадр каждой остановки, по нажатию — на весь экран. */
export function StopGallery({ ids }: { ids: string[] }) {
  const items = ids.map((id) => ({ id, data: contentOf(id) })).filter((x) => x.data.photos.length);
  if (!items.length) return null;
  return (
    <ul className="gallery">
      {items.map(({ id, data }) => (
        <li key={id}>
          <button type="button" onClick={() => useTour.getState().openPhoto(data.photos, 0, data.title)}>
            <img src={small(data.photos[0].url)} alt={data.title} loading="lazy" onError={(e) => (e.currentTarget.closest('li')!.hidden = true)} />
            <span>{data.title}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Фото из дневника. */
export function OwnGallery({ entries }: { entries: Entry[] }) {
  const [shots, setShots] = useState<(Shot & { title: string })[]>([]);
  useEffect(() => {
    const list = entries.flatMap((e) => e.photos.map((blob) => ({ url: URL.createObjectURL(blob), credit: 'Ваше фото', title: e.title })));
    setShots(list);
    return () => list.forEach((x) => URL.revokeObjectURL(x.url));
  }, [entries.map((e) => e.id).join()]);

  if (!shots.length) return null;
  return (
    <ul className="gallery">
      {shots.map((shot, i) => (
        <li key={shot.url}>
          <button type="button" onClick={() => useTour.getState().openPhoto(shots, i, shot.title)}>
            <img src={shot.url} alt={shot.title} />
            <span>{shot.title}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
