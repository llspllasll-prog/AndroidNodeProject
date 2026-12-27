// @ts-check

/**
 * URL и ключ проекта Supabase.
 * publishable-ключ безопасно хранить в клиенте.
 */
const SUPABASE_URL = "https://ohfjgeymogtkqzeaickg.supabase.co";
const SUPABASE_KEY = "sb_publishable_LXDilqVxTkldyws1Yu1EEQ_dpA-WSe1";

/**
 * Создаёт клиент Supabase, если библиотека загружена (через CDN).
 * Если библиотеки нет — возвращает null (сработает fallback на localStorage).
 *
 * @returns {import("@supabase/supabase-js").SupabaseClient | null}
 */
export function createSupabaseClient() {
  // @ts-ignore — window.supabase приходит из CDN-скрипта в index.html
  if (window.supabase && typeof window.supabase.createClient === "function") {
    // @ts-ignore
    return window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  }
  return null;
}