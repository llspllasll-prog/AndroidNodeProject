// @ts-check

import { Ring } from "../domain/Ring.js";

/**
 * Интерфейс репозитория колец.
 */
export class RingRepository {
  /**
   * @returns {Promise<Ring[]>}
   */
  async loadAll() {
    throw new Error("RingRepository.loadAll() must be implemented");
  }

  /**
   * @param {Ring[]} rings
   * @returns {Promise<void>}
   */
  async saveAll(rings) {
    throw new Error("RingRepository.saveAll() must be implemented");
  }

  /**
   * @param {string} id
   * @returns {Promise<void>}
   */
  async delete(id) {
    throw new Error("RingRepository.delete() must be implemented");
  }

  /**
   * Удаляет все кольца, в которых встречается указанная нода
   * (как small или как big).
   *
   * Зачем отдельный метод: при удалении ноды нужно почистить кольца,
   * где она была. Это точечная операция, а не «удалить все кольца».
   *
   * @param {string} nodeId
   * @returns {Promise<void>}
   */
  async deleteByNode(nodeId) {
    throw new Error("RingRepository.deleteByNode() must be implemented");
  }
}