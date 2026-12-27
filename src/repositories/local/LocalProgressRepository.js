// @ts-check

import { ProgressRepository } from "../ProgressRepository.js";

const STATUS_KEY = "prog_tree_status_v52";

/**
 * Репозиторий прогресса на localStorage.
 * Используется для гостей (анонимных пользователей).
 */
export class LocalProgressRepository extends ProgressRepository {
  /**
   * @param {string} userId — не используется, но оставлен для совместимости
   * @returns {Promise<string[]>}
   */
  async loadMasteredIds(userId) {
    let raw = "[]";
    try {
      raw = localStorage.getItem(STATUS_KEY) || "[]";
    } catch (e) { return []; }

    let arr = [];
    try { arr = JSON.parse(raw); } catch (e) { return []; }
    return Array.isArray(arr) ? arr : [];
  }

  /**
   * @param {string} userId
   * @param {string[]} ids
   * @returns {Promise<void>}
   */
  async saveMasteredIds(userId, ids) {
    try {
      localStorage.setItem(STATUS_KEY, JSON.stringify(ids));
    } catch (e) {}
  }
}