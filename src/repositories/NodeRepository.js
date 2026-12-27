// @ts-check

import { Node } from "../domain/Node.js";

/**
 * Интерфейс репозитория нод.
 *
 * Реализации:
 * - SupabaseNodeRepository — читает/пишет в таблицу `nodes` в Supabase
 * - LocalNodeRepository    — читает/пишет в localStorage
 *
 * Все методы асинхронные, чтобы интерфейс был единым для sync (localStorage)
 * и async (Supabase) источников.
 */
export class NodeRepository {
  /**
   * Загружает все ноды из источника.
   * @returns {Promise<Node[]>} — массив экземпляров Node (не plain-объектов!)
   */
  async loadAll() {
    throw new Error("NodeRepository.loadAll() must be implemented");
  }

  /**
   * Сохраняет ВСЕ ноды (полная замена содержимого источника).
   * @param {Node[]} nodes
   * @returns {Promise<void>}
   */
  async saveAll(nodes) {
    throw new Error("NodeRepository.saveAll() must be implemented");
  }

  /**
   * Удаляет одну ноду по id.
   * @param {string} id
   * @returns {Promise<void>}
   */
  async delete(id) {
    throw new Error("NodeRepository.delete() must be implemented");
  }
}