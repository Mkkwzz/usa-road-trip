import { useEffect, useRef, useState } from 'react';
import { useTour } from './store';

export function Lightbox() {
  const box = useTour((s) => s.lightbox);
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!box) return;
    setIndex(box.index);
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [box]);

  if (!box) return null;
  const shot = box.shots[Math.min(index, box.shots.length - 1)];
  const move = (d: number) => setIndex((i) => (i + d + box.shots.length) % box.shots.length);

  return (
    <dialog
      ref={dialog}
      className="lightbox"
      aria-label={box.title}
      onClose={() => useTour.getState().closePhoto()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'ArrowRight') move(1);
        if (e.key === 'ArrowLeft') move(-1);
      }}
    >
      <img src={shot.url} alt={box.title} />
      <footer>
        <div>
          <strong>{box.title}</strong>
          {shot.creditUrl ? <a href={shot.creditUrl} target="_blank" rel="noreferrer">{shot.credit}</a> : <small>{shot.credit}</small>}
          {shot.licenseUrl && <a href={shot.licenseUrl} target="_blank" rel="noreferrer">Условия лицензии</a>}
        </div>
        {box.shots.length > 1 && (
          <>
            <button type="button" onClick={() => move(-1)}>Назад</button>
            <span>{index + 1} из {box.shots.length}</span>
            <button type="button" onClick={() => move(1)}>Дальше</button>
          </>
        )}
        <button type="button" onClick={() => dialog.current?.close()}>Закрыть</button>
      </footer>
    </dialog>
  );
}
