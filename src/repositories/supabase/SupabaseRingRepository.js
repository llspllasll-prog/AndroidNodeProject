// @ts-check

import { RingRepository } from "../RingRepository.js";
import { Ring } from "../../domain/Ring.js";

/**
 * Репозиторий колец в Supabase.
 * Работает с таблицей `rings`.
 */
export class SupabaseRingRepository extends RingRepository {
  /**
   * @param {import("@supabase/supabase-js").SupabaseClient} supa
   */
  constructor(supa) {
    super();
    this.supa = supa;
  }

  /**
   * @returns {Promise<Ring[]>}
   */
  async loadAll() {
    const { data, error } = await this.supa.from("rings").select("*");
    if (error) {
      console.error("SupabaseRingRepository.loadAll:", error.message);
      return [];
    }
    if (!Array.isArray(data)) return [];
    return data
      .filter(r => r && r.id)
      .map(r => new Ring(r));
  }

  /**
   * @param {Ring[]} rings
   * @returns {Promise<void>}
   */
  async saveAll(rings) {
    if (rings.length === 0) return;
    const rows = rings.map(r => r.toJSON());
    const { error } = await this.supa.from("rings").upsert(rows);
    if (error) {
      console.error("SupabaseRingRepository.saveAll:", error.message);
    }
  }

  /**
   * @param {string} id
   * @returns {Promise<void>}
   */
  async delete(id) {
    const { error } = await this.supa.from("rings").delete().eq("id", id);
    if (error) {
      console.error("SupabaseRingRepository.delete:", error.message);
    }
  }

  /**
   * Удаляет только те кольца, которые содержат указанную ноду.
   *
   * В старом app.js была ошибка: удалялись ВСЕ кольца.
   * Здесь исправлено: сначала загружаем, фильтруем, удаляем только нужные.
   *
   * @param {string} nodeId
   * @returns {Promise<void>}
   */
  async deleteByNode(nodeId) {
    const all = await this.loadAll();
    const toDelete = all.filter(
      r => r.small.includes(nodeId) || r.big === nodeId
    );
    if (toDelete.length === 0) return;
    const ids = toDelete.map(r => r.id);
    const { error } = await this.supa.from("rings").delete().in("id", ids);
    if (error) {
      console.error("SupabaseRingRepository.deleteByNode:", error.message);
    }
  }
}