// @ts-check

import { ProgressRepository } from "../ProgressRepository.js";

/**
 * Репозиторий прогресса в Supabase.
 * Работает с таблицей `progress`.
 */
export class SupabaseProgressRepository extends ProgressRepository {
  /**
   * @param {import("@supabase/supabase-js").SupabaseClient} supa
   */
  constructor(supa) {
    super();
    this.supa = supa;
  }

  /**
   * @param {string} userId
   * @returns {Promise<string[]>}
   */
  async loadMasteredIds(userId) {
    if (!userId || userId === "guest") return [];
    const { data, error } = await this.supa
      .from("progress")
      .select("node_id")
      .eq("user_id", userId);
    if (error) {
      console.error("SupabaseProgressRepository.loadMasteredIds:", error.message);
      return [];
    }
    if (!Array.isArray(data)) return [];
    return data.map(r => r.node_id).filter(Boolean);
  }

  /**
   * Сохраняет прогресс: сначала удаляет старые записи пользователя,
   * затем вставляет новые. Это «полная замена» — так проще, чем
   * вычислять diff (какие ноды добавились, какие убрались).
   *
   * @param {string} userId
   * @param {string[]} ids
   * @returns {Promise<void>}
   */
  async saveMasteredIds(userId, ids) {
    if (!userId || userId === "guest") return;
    const { error: delError } = await this.supa
      .from("progress")
      .delete()
      .eq("user_id", userId);
    if (delError) {
      console.error("SupabaseProgressRepository.saveMasteredIds (delete):", delError.message);
      return;
    }

    if (ids.length === 0) return;

    const rows = ids.map(node_id => ({ user_id: userId, node_id }));
    const { error } = await this.supa.from("progress").insert(rows);
    if (error) {
      console.error("SupabaseProgressRepository.saveMasteredIds (insert):", error.message);
    }
  }
}