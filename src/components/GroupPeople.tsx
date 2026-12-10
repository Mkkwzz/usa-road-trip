import { useEffect, useState, type FormEvent } from 'react';
import { groupConfigured } from '../group/config';
import { useGroup } from '../group/store';

export function GroupPeople() {
  const g = useGroup();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [groupName, setGroupName] = useState('');
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => void g.init(), []);
  useEffect(() => setName(g.name), [g.name]);

  if (!groupConfigured) {
    return (
      <>
        <h2>Группа друзей</h2>
        <p className="lead">Здесь друзья входят по приглашению, загружают фото и видео из мест, а потом из них собирается общий ролик.</p>
        <p className="warning">Группы пока не подключены к серверу. Нужно один раз создать бесплатный проект Supabase и передать его публичный адрес и публичный ключ. Пошаговая инструкция лежит в файле docs/supabase-setup.md в репозитории.</p>
        <p className="hint">Остальное работает без сервера: вкладка «Ролик» собирает видео из ваших фото, а «Расходы» делят траты поездки.</p>
      </>
    );
  }

  const submit = (fn: () => Promise<void>) => (e: FormEvent) => {
    e.preventDefault();
    void fn();
  };
  const active = g.groups.find((x) => x.id === g.activeId);
  const isOwner = !!active && active.created_by === g.user?.id;

  return (
    <>
      <h2>Группа друзей</h2>
      {g.busy && <p className="hint" role="status">{g.busy}…</p>}
      {g.error && <p className="warning" role="alert">{g.error}</p>}
      {g.notice && <p className="tip" role="status">{g.notice}</p>}

      {!g.user ? (
        <form className="entry-form" onSubmit={submit(() => g.sendLink(email))}>
          <p className="lead">Вход без пароля: пришлём письмо со ссылкой. Нужна настоящая почта, которой вы пользуетесь.</p>
          <label>Почта<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
          <button type="submit" className="primary" disabled={!!g.busy}>Прислать ссылку для входа</button>
        </form>
      ) : (
        <>
          <form className="add-row" onSubmit={submit(() => g.saveName(name))}>
            <label>Ваше имя в группе<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Как вас зовут друзья" /></label>
            <button type="submit">Сохранить</button>
          </form>
          {!g.name && <p className="hint">Без имени друзья увидят вас как «Без имени».</p>}

          {g.groups.length > 0 && (
            <label className="search-line">Группа
              <select value={g.activeId ?? ''} onChange={(e) => void g.select(e.target.value || null)}>
                {g.groups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
          )}

          {active && (
            <>
              <h3>{active.name}</h3>
              <ul className="plain">
                {g.members.map((m) => <li key={m.user_id}><span>{m.name}{m.user_id === g.user?.id && ' (вы)'}</span><small>{m.role === 'owner' ? 'создатель' : 'участник'}</small></li>)}
              </ul>
              {isOwner && g.code && (
                <div className="invite">
                  <small>Код приглашения. Отправьте его только тем, кого хотите пригласить.</small>
                  <strong>{g.code}</strong>
                  <button type="button" onClick={() => navigator.clipboard?.writeText(g.code!).then(() => setCopied(true))}>{copied ? 'Скопировано' : 'Скопировать'}</button>
                </div>
              )}
              <div className="actions">
                <button type="button" onClick={() => void g.refresh()}>Обновить</button>
                <button type="button" className="link danger" onClick={() => window.confirm('Выйти из группы? Ваши фото в ней останутся, пока вы их не удалите.') && void g.leave()}>Выйти из группы</button>
              </div>
            </>
          )}

          <h3>{g.groups.length ? 'Ещё одна группа' : 'Начать'}</h3>
          <form className="add-row" onSubmit={submit(async () => { await g.createGroup(groupName); setGroupName(''); })}>
            <label>Создать группу<input value={groupName} maxLength={60} onChange={(e) => setGroupName(e.target.value)} placeholder="Название" required /></label>
            <button type="submit" disabled={!!g.busy}>Создать</button>
          </form>
          <form className="add-row" onSubmit={submit(async () => { await g.joinGroup(code); setCode(''); })}>
            <label>Войти по коду<input value={code} maxLength={16} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="8 символов" required /></label>
            <button type="submit" disabled={!!g.busy}>Войти</button>
          </form>
          <p className="hint">Фото и видео группы видят только её участники. Вы можете удалить свои файлы в любой момент.</p>
          <button type="button" className="link" onClick={() => void g.signOut()}>Выйти из аккаунта</button>
        </>
      )}
    </>
  );
}
