// @ts-check

/**
 * Сервис баланса (очков).
 */
export class BalanceService {
  /**
   * @param {Object} deps
   * @param {any} deps.balanceRepo
   * @param {any} deps.authService
   */
  constructor({ balanceRepo, authService }) {
    this.balanceRepo = balanceRepo;
    this.authService = authService;

    /** @type {number} */
    this.points = 0;
  }

  /**
   * Загружает баланс текущего пользователя.
   */
  async reload() {
    const userId = this.authService.user?.id;
    if (!userId) {
      this.points = 0;
      return;
    }
    this.points = await this.balanceRepo.load(userId);
  }

  /**
   * Открывает ноду за 1 очко.
   * @param {string} nodeId
   */
  async openNode(nodeId) {
    await this.balanceRepo.openNode(nodeId);
  }

  /**
   * @returns {Promise<any[]>}
   */
  async listAll() {
    return this.balanceRepo.listAll();
  }

  /**
   * @param {string} email
   * @param {number} delta
   */
  async adminAddPoints(email, delta) {
    await this.balanceRepo.adminAddPoints(email, delta);
  }

    /**
   * Сбросить прогресс пользователя (только админ).
   * @param {string} email
   */
  async resetProgress(email) {
    await this.balanceRepo.resetProgress(email);
  }
}