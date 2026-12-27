// @ts-check

import { Tree } from "../domain/Tree.js";
import { Node } from "../domain/Node.js";
import { Ring } from "../domain/Ring.js";
import { NodeStatus } from "../domain/enums.js";

/**
 * Сервис дерева.
 *
 * Знает:
 * - как загрузить ноды, кольца, прогресс через репозитории
 * - как собрать из них Tree
 * - как сохранить изменения
 *
 * Не знает:
 * - про DOM
 * - про то, какая реализация репозитория (Supabase или Local)
 */
export class TreeService {
  /**
   * @param {Object} deps
   * @param {import("../repositories/NodeRepository.js").NodeRepository} deps.nodeRepo
   * @param {import("../repositories/RingRepository.js").RingRepository} deps.ringRepo
   * @param {import("../repositories/ProgressRepository.js").ProgressRepository} deps.progressRepo
   * @param {import("./AuthService.js").AuthService} deps.authService
   */
  constructor({ nodeRepo, ringRepo, progressRepo, authService }) {
    this.nodeRepo = nodeRepo;
    this.ringRepo = ringRepo;
    this.progressRepo = progressRepo;
    this.authService = authService;
  }

  /**
   * Загружает всё дерево: ноды, кольца, прогресс.
   * Собирает Tree, применяет прогресс, пересчитывает статусы.
   *
   * @returns {Promise<Tree>}
   */
  async load() {
    const [nodes, rings] = await Promise.all([
      this.nodeRepo.loadAll(),
      this.ringRepo.loadAll(),
    ]);

    const tree = new Tree();

    // 1. Добавляем ноды
    nodes.forEach(n => tree.addNode(n));

    // 2. Добавляем кольца
    rings.forEach(r => tree.addRing(r));

    // 3. Загружаем прогресс (только для студента/админа, не для гостя)
    const role = this.authService.currentRole();
    const userId = this.authService.user?.id || "guest";
    const masteredIds = await this.progressRepo.loadMasteredIds(userId);

    // 4. Применяем прогресс
    masteredIds.forEach(id => {
      if (tree.getNode(id)) {
        tree.setStatus(id, NodeStatus.MASTERED);
      }
    });

    // 5. Приводим в согласованность и пересчитываем доступные
    tree.enforceConsistency();
    tree.recalcAvailable();

    // 6. Строим связи
    tree.buildLinks();

    return tree;
  }

  /**
   * Сохраняет позиции всех нод.
   * @param {Tree} tree
   * @returns {Promise<void>}
   */
  async savePositions(tree) {
    await this.nodeRepo.saveAll(tree.allNodes());
  }

  /**
   * Сохраняет все ноды (например, после редактирования).
   * @param {Tree} tree
   * @returns {Promise<void>}
   */
  async saveNodes(tree) {
    await this.nodeRepo.saveAll(tree.allNodes());
  }

  /**
   * Сохраняет все кольца.
   * @param {Tree} tree
   * @returns {Promise<void>}
   */
  async saveRings(tree) {
    await this.ringRepo.saveAll(tree.rings);
  }

  /**
   * Сохраняет прогресс (mastered-ids).
   * @param {Tree} tree
   * @returns {Promise<void>}
   */
  async saveProgress(tree) {
    const userId = this.authService.user?.id || "guest";
    await this.progressRepo.saveMasteredIds(userId, tree.masteredIds());
  }
}