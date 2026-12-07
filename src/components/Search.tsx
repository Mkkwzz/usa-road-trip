import { useState, type FormEvent } from 'react';
import { searchPlaces, type SearchHit } from '../services/places';
import { useStore } from '../store';

export function Search() {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  // Поиск только по Enter: Nominatim не разрешает подсказки на каждую букву.
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setStatus('Ищу…');
    setHits(null);
    try {
      const found = await searchPlaces(query.trim());
      setHits(found);
      setStatus(found.length ? null : 'Ничего не найдено в США. Попробуйте название на английском.');
    } catch (error) {
      setStatus((error as Error).message);
    }
  };

  const pick = (hit: SearchHit) => {
    setHits(null);
    setQuery(hit.name);
    useStore.getState().select({
      coords: hit.coords,
      name: hit.name,
      place: { id: `search/${hit.coords.join(',')}`, name: hit.name, category: 'culture', type: hit.detail, coords: hit.coords },
    });
  };

  return (
    <div className="search" onKeyDown={(e) => e.key === 'Escape' && (setHits(null), setStatus(null))}>
      <form role="search" onSubmit={submit}>
        <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setStatus(null); setHits(null); }} placeholder="Город, штат или парк в США" aria-label="Поиск по США" />
        <button type="submit">Найти</button>
      </form>
      {status && <p>{status}</p>}
      {hits && hits.length > 0 && (
        <ul>
          {hits.map((h) => (
            <li key={`${h.coords}`}><button type="button" onClick={() => pick(h)}>{h.name}<small>{h.detail}</small></button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
