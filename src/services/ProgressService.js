// @ts-check

import { NodeStatus, Role } from "../domain/enums.js";

/**
 * Сервис прогресса.
 */
export class ProgressService {
  /**
   * @param {Object} deps
   * @param {any} deps.authService
   * @param {any} deps.treeService
   * @param {any} deps.balanceService
   * @param {any} deps.authStore
   */
  constructor({ authService, treeService, balanceService, authStore }) {
    this.authService = authService;
    this.treeService = treeService;
    this.balanceService = balanceService;
    this.authStore = authStore;

    /** @type {Set<string>} */
    this._busy = new Set();
  }

  /**
   * @param {import("../domain/Tree.js").Tree} tree
   * @param {string} nodeId
   * @returns {Promise<{ ok: boolean, reason?: string, error?: string }>}
   */
  async toggle(tree, nodeId) {
    const role = this.authService.currentRole();
    const status = tree.getStatus(nodeId);

    if (role === Role.GUEST) {
      return this._toggleGuest(tree, nodeId, status);
    }
    if (role === Role.ADMIN) {
      return this._toggleAdmin(tree, nodeId, status);
    }
    return this._toggleStudent(tree, nodeId, status);
  }

  async _toggleGuest(tree, nodeId, status) {
    if (status === NodeStatus.MASTERED) {
      if (!tree.canUnlearn(nodeId)) return { ok: false, reason: "has_mastered_descendants" };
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

  async _toggleAdmin(tree, nodeId, status) {
    if (status === NodeStatus.MASTERED) {
      if (!tree.canUnlearn(nodeId)) return { ok: false, reason: "has_mastered_descendants" };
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

  async _toggleStudent(tree, nodeId, status) {
    if (status === NodeStatus.MASTERED) return { ok: false, reason: "already" };
    if (status === NodeStatus.LOCKED) return { ok: false, reason: "locked" };
    if (!tree.canTake(nodeId)) return { ok: false, reason: "locked" };
    if (this.balanceService.points < 1) return { ok: false, reason: "no_points" };

    // Защита от повторного клика по той же ноде, пока идёт RPC
    if (this._busy.has(nodeId)) return { ok: false, reason: "busy" };
    this._busy.add(nodeId);

    try {
      await this.balanceService.openNode(nodeId);
    } catch (e) {
      this._busy.delete(nodeId);
      return { ok: false, reason: "rpc_error", error: e instanceof Error ? e.message : "Ошибка" };
    }

    // Локально обновляем модель и баланс, чтобы UI перерисовался сразу
    tree.setStatus(nodeId, NodeStatus.MASTERED);
    tree.recalcAvailable();
    await this.balanceService.reload();
    this.authStore.setPoints(this.balanceService.points);

    this._busy.delete(nodeId);
    return { ok: true };
  }
}