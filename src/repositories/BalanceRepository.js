// @ts-check

/**
 * @typedef {Object} StudentBalance
 * @property {string} email
 * @property {number} balance   — текущий остаток очков
 * @property {number} spent     — сколько потрачено
 * @property {number} points    — сколько всего начислено
 */

/**
 * Интерфейс репозитория баланса (очков студентов).
 */
export class BalanceRepository {
  /**
   * Загружает текущий баланс пользователя.
   * @param {string} userId
   * @returns {Promise<number>}
   */
  async load(userId) {
    throw new Error("BalanceRepository.load() must be implemented");
  }

  /**
   * Открывает ноду за 1 очко (вызывает RPC open_node в Supabase).
   * @param {string} nodeId
   * @returns {Promise<void>}
   */
  async openNode(nodeId) {
    throw new Error("BalanceRepository.openNode() must be implemented");
  }

  /**
   * Список всех студентов с балансами (только для админа).
   * @returns {Promise<StudentBalance[]>}
   */
  async listAll() {
    throw new Error("BalanceRepository.listAll() must be implemented");
  }

  /**
   * Начисляет или списывает очки студенту (только для админа).
   * @param {string} email
   * @param {number} delta — может быть отрицательным
   * @returns {Promise<void>}
   */
  async adminAddPoints(email, delta) {
    throw new Error("BalanceRepository.adminAddPoints() must be implemented");
  }
}