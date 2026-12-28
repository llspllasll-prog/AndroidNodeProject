// @ts-check

import { BalanceRepository } from "../BalanceRepository.js";

/**
 * Репозиторий баланса в Supabase.
 * Работает с таблицей `profile_balance` и RPC-функциями.
 */
export class SupabaseBalanceRepository extends BalanceRepository {
  /**
   * @param {import("@supabase/supabase-js").SupabaseClient} supa
   */
  constructor(supa) {
    super();
    this.supa = supa;
  }

  /**
   * @param {string} userId
   * @returns {Promise<number>}
   */
  async load(userId) {
    const { data, error } = await this.supa
      .from("profiles")
      .select("points")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) {
      console.error("SupabaseBalanceRepository.load:", error.message);
      return 0;
    }
    return (data && Number(data.points)) || 0;
  }

  /**
   * @param {string} nodeId
   * @returns {Promise<void>}
   */
  async openNode(nodeId) {
    const { error } = await this.supa.rpc("open_node", { p_node: nodeId });
    // Здесь ошибка ВАЖНА для вызывающего кода (например, «нет очков»),
    // поэтому пробрасываем её наверх, а не глотаем.
    if (error) throw new Error(error.message);
  }

  /**
   * @returns {Promise<import("../BalanceRepository.js").StudentBalance[]>}
   */
  async listAll() {
    const { data, error } = await this.supa.rpc("students_balances");
    if (error) {
      console.error("SupabaseBalanceRepository.listAll:", error.message);
      return [];
    }
    return Array.isArray(data) ? data : [];
  }

  /**
   * @param {string} email
   * @param {number} delta
   * @returns {Promise<void>}
   */
  async adminAddPoints(email, delta) {
    const { error } = await this.supa.rpc("admin_add_points", {
      p_email: email,
      p_delta: delta,
    });
    if (error) throw new Error(error.message);
  }

  /**
 * Сбрасывает прогресс пользователя (удаляет progress, возвращает потраченные очки).
 * @param {string} email
 * @returns {Promise<void>}
 */
  async resetProgress(email) {
    const { error } = await this.supa.rpc("admin_reset_user_progress", { p_email: email });
    if (error) throw new Error(error.message);
  }
}