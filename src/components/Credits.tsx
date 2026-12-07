import { useRef } from 'react';
import { photosOf } from '../data/photos';
import { STOPS } from '../data/trip';

/** Все фотографии мест с авторами и лицензиями. */
export function Credits() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="link" onClick={() => dialog.current?.showModal()}>Фото и лицензии</button>
      <dialog ref={dialog} className="credits" aria-label="Фото и лицензии" onKeyDown={(e) => e.stopPropagation()}>
        <h3>Фото и лицензии</h3>
        <p className="hint">Все снимки с Wikimedia Commons. Миниатюры обрезаны под размер ячейки.</p>
        <ul>
          {Object.keys(STOPS).flatMap((id) =>
            photosOf(id).map((p, i) => (
              <li key={`${id}-${i}`}>
                <a href={p.page} target="_blank" rel="noreferrer">{STOPS[id].name}, фото {i + 1}</a>: {p.author},{' '}
                {p.licenseUrl ? <a href={p.licenseUrl} target="_blank" rel="noreferrer">{p.license}</a> : p.license}
              </li>
            )),
          )}
        </ul>
        <button type="button" onClick={() => dialog.current?.close()}>Закрыть</button>
      </dialog>
    </>
  );
}
