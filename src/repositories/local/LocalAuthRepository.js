// @ts-check

import { AuthRepository } from "../AuthRepository.js";

/**
 * Репозиторий аутентификации для локального режима.
 * Всегда возвращает гостя (анонимного пользователя).
 */
export class LocalAuthRepository extends AuthRepository {
  /**
   * @returns {Promise<import("../AuthRepository.js").AuthUser | null>}
   */
  async currentUser() {
    return { id: "guest", email: null, isAnonymous: true };
  }

  /**
   * @returns {Promise<import("../AuthRepository.js").AuthUser | null>}
   */
  async signInAnonymously() {
    return { id: "guest", email: null, isAnonymous: true };
  }

  /**
   * @param {string} email
   * @param {string} password
   * @returns {Promise<import("../AuthRepository.js").AuthUser>}
   */
  async signInWithPassword(email, password) {
    throw new Error("Локальный режим: вход по паролю недоступен");
  }

  /**
   * @returns {Promise<void>}
   */
  async signOut() {
    // ничего не делаем
  }

  /**
   * @returns {Promise<boolean>}
   */
  async isAdmin() {
    return false;
  }

  /**
   * @param {(user: import("../AuthRepository.js").AuthUser | null) => void} cb
   */
  onAuthChange(cb) {
    // локальный режим — пользователь не меняется
  }
}