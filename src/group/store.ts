// Группы друзей на Supabase. Библиотека подгружается только при открытии раздела.
import exifr from 'exifr';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { create } from 'zustand';
import { shrinkPhoto } from '../journal';
import { STOPS } from '../trip/current';
import { SUPABASE_KEY, SUPABASE_URL, groupConfigured } from './config';

export interface GroupInfo {
  id: string;
  name: string;
  created_by: string;
}

export interface Member {
  user_id: string;
  role: 'owner' | 'member';
  name: string;
}

export interface GroupPhoto {
  id: string;
  group_id: string;
  author_id: string;
  kind: 'photo' | 'video';
  storage_path: string;
  taken_at: string | null;
  lat: number | null;
  lng: number | null;
  stop_id: string | null;
  caption: string;
  consent: boolean;
  created_at: string;
  url?: string;
}

interface GroupState {
  ready: boolean;
  user: User | null;
  name: string;
  groups: GroupInfo[];
  activeId: string | null;
  members: Member[];
  photos: GroupPhoto[];
  code: string | null;
  busy: string | null;
  error: string | null;
  notice: string | null;

  init: () => Promise<void>;
  sendLink: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  saveName: (name: string) => Promise<void>;
  createGroup: (name: string) => Promise<void>;
  joinGroup: (code: string) => Promise<void>;
  select: (id: string | null) => Promise<void>;
  refresh: () => Promise<void>;
  upload: (files: File[], options: { stopId?: string; consent: boolean }) => Promise<void>;
  removePhoto: (photo: GroupPhoto) => Promise<void>;
  leave: () => Promise<void>;
}

let client: Promise<SupabaseClient> | null = null;

function getClient(): Promise<SupabaseClient> {
  client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } }));
  return client;
}

const message = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : 'Что-то пошло не так');

export const useGroup = create<GroupState>()((set, get) => {
  /** Обёртка: показывает, что идёт работа, и превращает исключения в понятное сообщение. */
  const run = async (label: string, job: () => Promise<void>) => {
    set({ busy: label, error: null, notice: null });
    try {
      await job();
    } catch (e) {
      set({ error: message(e) });
    } finally {
      set({ busy: null });
    }
  };

  const loadGroups = async () => {
    const db = await getClient();
    const { data, error } = await db.from('groups').select('id, name, created_by').order('created_at');
    if (error) throw error;
    const groups = (data ?? []) as GroupInfo[];
    const activeId = groups.some((g) => g.id === get().activeId) ? get().activeId : (groups[0]?.id ?? null);
    set({ groups, activeId });
    if (activeId) await get().refresh();
    else set({ members: [], photos: [], code: null });
  };

  return {
    ready: false,
    user: null,
    name: '',
    groups: [],
    activeId: null,
    members: [],
    photos: [],
    code: null,
    busy: null,
    error: null,
    notice: null,

    init: async () => {
      if (!groupConfigured || get().ready) return;
      set({ ready: true });
      const db = await getClient();
      const apply = async (user: User | null) => {
        set({ user });
        if (!user) {
          set({ groups: [], members: [], photos: [], activeId: null, code: null, name: '' });
          return;
        }
        await run('Загружаю группы', async () => {
          const { data } = await db.from('profiles').select('display_name').eq('id', user.id).maybeSingle();
          set({ name: data?.display_name ?? '' });
          await loadGroups();
        });
      };
      db.auth.onAuthStateChange((_event, session) => {
        // Выносим из колбэка: внутри него нельзя дожидаться запросов к клиенту.
        setTimeout(() => void apply(session?.user ?? null), 0);
      });
      const { data } = await db.auth.getSession();
      await apply(data.session?.user ?? null);
    },

    sendLink: (email) =>
      run('Отправляю письмо', async () => {
        const db = await getClient();
        const { error } = await db.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${location.origin}${import.meta.env.BASE_URL}` } });
        if (error) throw error;
        set({ notice: 'Письмо отправлено. Откройте ссылку из него на этом же устройстве. Если письма нет, проверьте спам и подождите минуту.' });
      }),

    signOut: () =>
      run('Выхожу', async () => {
        const db = await getClient();
        await db.auth.signOut();
      }),

    saveName: (name) =>
      run('Сохраняю имя', async () => {
        const user = get().user;
        if (!user) return;
        const db = await getClient();
        const { error } = await db.from('profiles').upsert({ id: user.id, display_name: name.trim().slice(0, 40) });
        if (error) throw error;
        set({ name: name.trim().slice(0, 40) });
        if (get().activeId) await get().refresh();
      }),

    createGroup: (name) =>
      run('Создаю группу', async () => {
        const db = await getClient();
        const { data, error } = await db.rpc('create_group', { group_name: name });
        if (error) throw error;
        set({ activeId: data as string });
        await loadGroups();
      }),

    joinGroup: (code) =>
      run('Вхожу в группу', async () => {
        const db = await getClient();
        const { data, error } = await db.rpc('join_group', { invite_code: code });
        if (error) throw error;
        set({ activeId: data as string });
        await loadGroups();
      }),

    select: async (id) => {
      set({ activeId: id, photos: [], members: [], code: null });
      if (id) await run('Загружаю', () => get().refresh());
    },

    refresh: async () => {
      const { activeId, user } = get();
      if (!activeId || !user) return;
      const db = await getClient();
      const [membersRes, photosRes, codeRes] = await Promise.all([
        db.from('group_members').select('user_id, role').eq('group_id', activeId),
        db.from('photos').select('*').eq('group_id', activeId).order('taken_at', { ascending: true, nullsFirst: false }),
        db.rpc('group_code', { target: activeId }),
      ]);
      if (membersRes.error) throw membersRes.error;
      if (photosRes.error) throw photosRes.error;
      const rows = (membersRes.data ?? []) as { user_id: string; role: 'owner' | 'member' }[];
      const { data: profiles } = await db.from('profiles').select('id, display_name').in('id', rows.map((r) => r.user_id));
      const names = new Map((profiles ?? []).map((p: { id: string; display_name: string }) => [p.id, p.display_name]));
      const photos = (photosRes.data ?? []) as GroupPhoto[];
      if (photos.length) {
        // Ссылки на файлы временные: так закрытое хранилище остаётся закрытым.
        const { data: signed } = await db.storage.from('group-media').createSignedUrls(photos.map((p) => p.storage_path), 3600);
        const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
        photos.forEach((p) => (p.url = urls.get(p.storage_path) ?? undefined));
      }
      set({
        members: rows.map((r) => ({ ...r, name: names.get(r.user_id) || 'Без имени' })),
        photos,
        code: (codeRes.data as string | null) ?? null,
      });
    },

    upload: (files, options) =>
      run('Загружаю файлы', async () => {
        const { activeId, user } = get();
        if (!activeId || !user) return;
        const db = await getClient();
        for (const file of files) {
          const isVideo = file.type.startsWith('video/');
          if (isVideo && file.size > 50 * 1024 * 1024) throw new Error(`Видео «${file.name}» больше 50 МБ. Бесплатный тариф не принимает такие файлы: сократите ролик.`);
          if (!isVideo && !file.type.startsWith('image/')) throw new Error(`«${file.name}» — не фото и не видео.`);
          // Метку места и времени читаем до пережатия: холст при сжатии стирает все метаданные.
          const exif = isVideo ? null : await exifr.parse(file, ['DateTimeOriginal', 'latitude', 'longitude']).catch(() => null);
          const blob = isVideo ? file : await shrinkPhoto(file);
          const ext = isVideo ? (file.name.split('.').pop() ?? 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') : 'jpg';
          const stop = options.stopId ? STOPS[options.stopId] : undefined;
          const path = `${activeId}/${user.id}/${crypto.randomUUID()}.${ext}`;
          const up = await db.storage.from('group-media').upload(path, blob, { contentType: isVideo ? file.type : 'image/jpeg', upsert: false });
          if (up.error) throw up.error;
          const takenAt = exif?.DateTimeOriginal instanceof Date ? exif.DateTimeOriginal.toISOString() : new Date(file.lastModified).toISOString();
          const { error } = await db.from('photos').insert({
            group_id: activeId,
            author_id: user.id,
            kind: isVideo ? 'video' : 'photo',
            storage_path: path,
            taken_at: takenAt,
            // Если на фото нет геометки, берём точку выбранной остановки: у друзей поездки могут отличаться.
            lat: Number.isFinite(exif?.latitude) ? exif.latitude : (stop?.coords[1] ?? null),
            lng: Number.isFinite(exif?.longitude) ? exif.longitude : (stop?.coords[0] ?? null),
            stop_id: options.stopId || null,
            consent: options.consent,
          });
          if (error) {
            await db.storage.from('group-media').remove([path]);
            throw error;
          }
        }
        await get().refresh();
        set({ notice: `Загружено файлов: ${files.length}.` });
      }),

    removePhoto: (photo) =>
      run('Удаляю', async () => {
        const db = await getClient();
        const { error } = await db.from('photos').delete().eq('id', photo.id);
        if (error) throw error;
        await db.storage.from('group-media').remove([photo.storage_path]);
        await get().refresh();
      }),

    leave: () =>
      run('Выхожу из группы', async () => {
        const { activeId, user } = get();
        if (!activeId || !user) return;
        const db = await getClient();
        const { error } = await db.from('group_members').delete().eq('group_id', activeId).eq('user_id', user.id);
        if (error) throw error;
        set({ activeId: null });
        await loadGroups();
      }),
  };
});
