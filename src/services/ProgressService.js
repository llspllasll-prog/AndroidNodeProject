// @ts-check

import { NodeStatus, Role } from "../domain/enums.js";

/**
 * Сервис прогресса.
 *
 * Отвечает за сценарий «кликнули по ноде»:
 * - гость — просто переключает статус локально
 * - админ — переключает статус и сохраняет
 * - студент — проверяет баланс, вызывает RPC, перезагружает
 */
export class ProgressService {
  /**
   * @param {Object} deps
   * @param {import("./AuthService.js").AuthService} deps.authService
   * @param {import("./TreeService.js").TreeService} deps.treeService
   * @param {import("./BalanceService.js").BalanceService} deps.balanceService
   */
  constructor({ authService, treeService, balanceService }) {
    this.authService = authService;
    this.treeService = treeService;
    this.balanceService = balanceService;
  }

  /**
   * Сценарий клика по ноде.
   *
   * @param {import("../domain/Tree.js").Tree} tree
   * @param {string} nodeId
   * @returns {Promise<{ ok: boolean, reason?: string }>}
   */
  async toggle(tree, nodeId) {
    const role = this.authService.currentRole();
    const status = tree.getStatus(nodeId);

    // ГОСТЬ — свободно переключает локально (не сохраняет в БД)
    if (role === Role.GUEST) {
      return this._toggleGuest(tree, nodeId, status);
    }

    // АДМИН — переключает и сохраняет
    if (role === Role.ADMIN) {
      return this._toggleAdmin(tree, nodeId, status);
    }

    // СТУДЕНТ — открывает за очки
    return this._toggleStudent(tree, nodeId, status);
  }

  /**
   * @param {import("../domain/Tree.js").Tree} tree
   * @param {string} nodeId
   * @param {string} status
   * @returns {Promise<{ ok: boolean, reason?: string }>}
   * @private
   */
  async _toggleGuest(tree, nodeId, status) {
    if (status === NodeStatus.MASTERED) {
      if (!tree.canUnlearn(nodeId)) {
        return { ok: false, reason: "has_mastered_descendants" };
      }
      tree.setStatus(nodeId, NodeStatus.LOCKED);
      tree.recalcAvailable();
      await this.treeService.saveProgress(tree);
      return { ok: true };
    }

    if (status === NodeStatus.AVAILABLE) {
      tree.setStatus(nodeId, NodeStatus.MASTERED);
      tree.recalcAvailable();
      await this.treeService.saveProgress(tree);
      return { ok: true };
    }

    return { ok: false, reason: "locked" };
  }

  /**
   * @param {import("../domain/Tree.js").Tree} tree
   * @param {string} nodeId
   * @param {string} status
   * @returns {Promise<{ ok: boolean, reason?: string }>}
   * @private
   */
  async _toggleAdmin(tree, nodeId, status) {
    if (status === NodeStatus.MASTERED) {
      if (!tree.canUnlearn(nodeId)) {
        return { ok: false, reason: "has_mastered_descendants" };
      }
      tree.setStatus(nodeId, NodeStatus.LOCKED);
      tree.recalcAvailable();
      await this.treeService.saveProgress(tree);
      return { ok: true };
    }

    if (status === NodeStatus.AVAILABLE) {
      tree.setStatus(nodeId, NodeStatus.MASTERED);
      tree.recalcAvailable();
      await this.treeService.saveProgress(tree);
      return { ok: true };
    }

    return { ok: false, reason: "locked" };
  }

  /**
   * @param {import("../domain/Tree.js").Tree} tree
   * @param {string} nodeId
   * @param {string} status
   * @returns {Promise<{ ok: boolean, reason?: string, error?: string }>}
   * @private
   */
  async _toggleStudent(tree, nodeId, status) {
    if (status === NodeStatus.MASTERED) {
      return { ok: false, reason: "already" };
    }

    if (status === NodeStatus.LOCKED) {
      return { ok: false, reason: "locked" };
    }

    // status === AVAILABLE
    if (!tree.canTake(nodeId)) {
      return { ok: false, reason: "locked" };
    }

    // Проверяем баланс
    if (this.balanceService.points < 1) {
      return { ok: false, reason: "no_points" };
    }

    // Открываем через RPC
    try {
      await this.balanceService.openNode(nodeId);
    } catch (e) {
      return { ok: false, reason: "rpc_error", error: e instanceof Error ? e.message : "Ошибка" };
    }

    // Перезагружаем баланс и статусы
    await this.balanceService.reload();
    await this.treeService.load();

    return { ok: true };
  }
}