// @ts-check

import { RingRepository } from "../RingRepository.js";
import { Ring } from "../../domain/Ring.js";

const RINGS_KEY = "prog_tree_rings_v52";

/**
 * Репозиторий колец на localStorage.
 */
export class LocalRingRepository extends RingRepository {
  /**
   * @returns {Promise<Ring[]>}
   */
  async loadAll() {
    let raw = "[]";
    try {
      raw = localStorage.getItem(RINGS_KEY) || "[]";
    } catch (e) { return []; }

    let arr = [];
    try { arr = JSON.parse(raw); } catch (e) { return []; }
    if (!Array.isArray(arr)) return [];

    return arr
      .filter(r => r && r.id)
      .map(r => new Ring(r));
  }

  /**
   * @param {Ring[]} rings
   * @returns {Promise<void>}
   */
  async saveAll(rings) {
    const out = rings.map(r => r.toJSON());
    try {
      localStorage.setItem(RINGS_KEY, JSON.stringify(out));
    } catch (e) {}
  }

  /**
   * @param {string} id
   * @returns {Promise<void>}
   */
  async delete(id) {
    const rings = await this.loadAll();
    await this.saveAll(rings.filter(r => r.id !== id));
  }

  /**
   * Удаляет все кольца, в которых встречается нода (small или big).
   * @param {string} nodeId
   * @returns {Promise<void>}
   */
  async deleteByNode(nodeId) {
    const rings = await this.loadAll();
    const filtered = rings.filter(
      r => !r.small.includes(nodeId) && r.big !== nodeId
    );
    await this.saveAll(filtered);
  }
}