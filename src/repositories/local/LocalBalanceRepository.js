// @ts-check

import { BalanceRepository } from "../BalanceRepository.js";

/**
 * Репозиторий баланса для локального режима.
 * В локальном режиме очки не начисляются и не тратятся —
 * студент не может открывать ноды за очки без Supabase.
 */
export class LocalBalanceRepository extends BalanceRepository {
  /**
   * @param {string} userId
   * @returns {Promise<number>}
   */
  async load(userId) {
    return 0;
  }

  /**
   * @param {string} nodeId
   * @returns {Promise<void>}
   */
  async openNode(nodeId) {
    throw new Error("Локальный режим: открытие нод за очки недоступно");
  }

  /**
   * @returns {Promise<import("../BalanceRepository.js").StudentBalance[]>}
   */
  async listAll() {
    return [];
  }

  /**
   * @param {string} email
   * @param {number} delta
   * @returns {Promise<void>}
   */
  async adminAddPoints(email, delta) {
    throw new Error("Локальный режим: начисление очков недоступно");
  }
}