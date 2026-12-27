// @ts-check

import { NodeRepository } from "../NodeRepository.js";
import { Node } from "../../domain/Node.js";

/**
 * Репозиторий нод в Supabase.
 * Работает с таблицей `nodes`.
 */
export class SupabaseNodeRepository extends NodeRepository {
  /**
   * @param {import("@supabase/supabase-js").SupabaseClient} supa
   */
  constructor(supa) {
    super();
    /** @type {import("@supabase/supabase-js").SupabaseClient} */
    this.supa = supa;
  }

  /**
   * @returns {Promise<Node[]>}
   */
  async loadAll() {
    const { data, error } = await this.supa.from("nodes").select("*");
    if (error) {
      console.error("SupabaseNodeRepository.loadAll:", error.message);
      return [];
    }
    if (!Array.isArray(data)) return [];
    return data
      .filter(n => n && n.id)
      .map(n => new Node(n));
  }

  /**
   * @param {Node[]} nodes
   * @returns {Promise<void>}
   */
  async saveAll(nodes) {
    if (nodes.length === 0) return;
    const rows = nodes.map(n => n.toJSON());
    const { error } = await this.supa.from("nodes").upsert(rows);
    if (error) {
      console.error("SupabaseNodeRepository.saveAll:", error.message);
    }
  }

  /**
   * @param {string} id
   * @returns {Promise<void>}
   */
  async delete(id) {
    const { error } = await this.supa.from("nodes").delete().eq("id", id);
    if (error) {
      console.error("SupabaseNodeRepository.delete:", error.message);
    }
  }
}