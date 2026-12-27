// @ts-check

import { NodeRepository } from "../NodeRepository.js";
import { Node } from "../../domain/Node.js";

/**
 * Ключ, под которым ноды хранятся в localStorage.
 * Должен совпадать с ключом из старого app.js, чтобы старые данные не потерялись.
 */
const NODES_KEY = "prog_tree_nodes_v52";

/**
 * Репозиторий нод на localStorage.
 * Используется как fallback, когда Supabase недоступен или пользователь — гость.
 */
export class LocalNodeRepository extends NodeRepository {
  /**
   * Загружает все ноды из localStorage.
   * @returns {Promise<Node[]>}
   */
  async loadAll() {
    let raw = "[]";
    try {
      raw = localStorage.getItem(NODES_KEY) || "[]";
    } catch (e) {
      // localStorage может быть недоступен (приватный режим) — вернём пустой список
      return [];
    }

    let arr = [];
    try {
      arr = JSON.parse(raw);
    } catch (e) {
      return [];
    }

    if (!Array.isArray(arr)) return [];

    // Превращаем plain-объекты в экземпляры Node, чтобы работали методы
    // (node.radius(), node.isBig(), node.toJSON()).
    return arr
      .filter(n => n && n.id)
      .map(n => new Node(n));
  }

  /**
   * Сохраняет все ноды в localStorage.
   * @param {Node[]} nodes
   * @returns {Promise<void>}
   */
  async saveAll(nodes) {
    const out = nodes.map(n => n.toJSON());
    try {
      localStorage.setItem(NODES_KEY, JSON.stringify(out));
    } catch (e) {
      // ignore — localStorage может быть переполнен или недоступен
    }
  }

  /**
   * Удаляет ноду по id.
   * @param {string} id
   * @returns {Promise<void>}
   */
  async delete(id) {
    const nodes = await this.loadAll();
    const filtered = nodes.filter(n => n.id !== id);
    await this.saveAll(filtered);
  }
}