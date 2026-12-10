// Публичные настройки Supabase. Ключ anon публичный по замыслу: данные защищают политики доступа в базе (supabase/schema.sql).
// Никогда не вставляйте сюда ключ service_role или любой «секретный» ключ.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? 'https://wvudftqnvxtncdoxizdp.supabase.co';
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_THq2xxYtqG9Inn8W3b5uqA_BjLlLHFv';

export const groupConfigured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(SUPABASE_URL) && SUPABASE_KEY.length > 20 && !SUPABASE_KEY.includes('service_role');
