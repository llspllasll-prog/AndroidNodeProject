// @ts-check

import { Tree } from "../domain/Tree.js";
import { NodeStatus } from "../domain/enums.js";

/**
 * Сервис дерева: загрузка/сохранение нод, колец, прогресса.
 */
export class TreeService {
  /**
   * @param {Object} deps
   * @param {any} deps.nodeRepo
   * @param {any} deps.ringRepo
   * @param {any} deps.progressRepo
   * @param {any} deps.authService
   */
  constructor({ nodeRepo, ringRepo, progressRepo, authService }) {
    this.nodeRepo = nodeRepo;
    this.ringRepo = ringRepo;
    this.progressRepo = progressRepo;
    this.authService = authService;
  }

  /**
   * Загружает всё дерево: ноды, кольца, прогресс.
   * @returns {Promise<Tree>}
   */
  async load() {
    const [nodes, rings] = await Promise.all([
      this.nodeRepo.loadAll(),
      this.ringRepo.loadAll(),
    ]);

    const tree = new Tree();

    nodes.forEach(n => tree.addNode(n));
    rings.forEach(r => tree.addRing(r));

    const userId = this.authService.user?.id || "guest";
    const masteredIds = await this.progressRepo.loadMasteredIds(userId);
    masteredIds.forEach(id => {
      if (tree.getNode(id)) {
        tree.setStatus(id, NodeStatus.MASTERED);
      }
    });

    tree.enforceConsistency();
    tree.recalcAvailable();
    tree.buildLinks();

    return tree;
  }

  /**
   * @param {Tree} tree
   * @returns {Promise<void>}
   */
  async savePositions(tree) {
    await this.nodeRepo.saveAll(tree.allNodes());
  }

  /**
   * @param {Tree} tree
   * @returns {Promise<void>}
   */
  async saveNodes(tree) {
    await this.nodeRepo.saveAll(tree.allNodes());
  }

  /**
   * Удаляет ноду из репозитория (из БД/localStorage).
   * @param {string} id
   * @returns {Promise<void>}
   */
  async deleteNode(id) {
    await this.nodeRepo.delete(id);
  }

  /**
   * @param {Tree} tree
   * @returns {Promise<void>}
   */
  async saveRings(tree) {
    await this.ringRepo.saveAll(tree.rings);
  }

  /**
   * @param {Tree} tree
   * @returns {Promise<void>}
   */
  async saveProgress(tree) {
    const userId = this.authService.user?.id || "guest";
    await this.progressRepo.saveMasteredIds(userId, tree.masteredIds());
  }
}