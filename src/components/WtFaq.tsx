import { useState } from 'react';
import { CHECKED_ON, FAQ, RED_FLAGS } from '../wt/data';

export function WtFaq() {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const list = q ? FAQ.filter((f) => `${f.q} ${f.a}`.toLowerCase().includes(q)) : FAQ;

  return (
    <>
      <h2>Справочник</h2>
      <p className="lead">Ответы только из официальных источников. У каждого есть ссылка. Проверено {new Date(`${CHECKED_ON}T12:00:00Z`).toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}.</p>
      <label className="search-line">Поиск по вопросам<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="например, налоги" /></label>

      {list.length === 0 && <p className="hint">Ничего не найдено. Это не значит, что правила нет: спросите спонсора или посмотрите j1visa.state.gov.</p>}
      <ul className="faq">
        {list.map((f) => (
          <li key={f.q}>
            <details>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
              <p className="hint">
                {f.verified ? 'Сверено с официальным источником.' : 'Не проверено по официальному источнику, уточните.'}
                {f.source && <> <a href={f.source.url} target="_blank" rel="noreferrer">{f.source.label}</a></>}
              </p>
            </details>
          </li>
        ))}
      </ul>

      <h3>Как отличить мошенников</h3>
      <p className="hint">Это мои практические признаки, а не официальный список.</p>
      <ul className="tasks">{RED_FLAGS.map((flag) => <li key={flag}>{flag}</li>)}</ul>
      <p className="warning">Вопросы о визе, налогах и статусе решает спонсор или специалист. Справочник их не заменяет.</p>
    </>
  );
}
