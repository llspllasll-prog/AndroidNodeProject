// @ts-check

import { BalanceRepository } from "../repositories/BalanceRepository.js";

/**
 * Сервис баланса (очков).
 */
export class BalanceService {
  /**
   * @param {Object} deps
   * @param {import("../repositories/BalanceRepository.js").BalanceRepository} deps.balanceRepo
   * @param {import("./AuthService.js").AuthService} deps.authService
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
   * Открывает ноду за 1 очко (RPC open_node).
   * @param {string} nodeId
   */
  async openNode(nodeId) {
    await this.balanceRepo.openNode(nodeId);
  }

  /**
   * Список всех студентов с балансами (только админ).
   * @returns {Promise<import("../repositories/BalanceRepository.js").StudentBalance[]>}
   */
  async listAll() {
    return this.balanceRepo.listAll();
  }

  /**
   * Начисляет/списывает очки (только админ).
   * @param {string} email
   * @param {number} delta
   */
  async adminAddPoints(email, delta) {
    await this.balanceRepo.adminAddPoints(email, delta);
  }
}