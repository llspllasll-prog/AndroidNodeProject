// @ts-check

/**
 * @typedef {Object} AuthUser
 * @property {string} id
 * @property {string | null} email
 * @property {boolean} isAnonymous — true, если это гость
 */

/**
 * Интерфейс репозитория аутентификации.
 */
export class AuthRepository {
  /**
   * Возвращает текущего пользователя или null.
   * @returns {Promise<AuthUser | null>}
   */
  async currentUser() {
    throw new Error("AuthRepository.currentUser() must be implemented");
  }

  /**
   * Анонимный вход (гость).
   * @returns {Promise<AuthUser | null>}
   */
  async signInAnonymously() {
    throw new Error("AuthRepository.signInAnonymously() must be implemented");
  }

  /**
   * Вход по email и паролю.
   * @param {string} email
   * @param {string} password
   * @returns {Promise<AuthUser>}
   */
  async signInWithPassword(email, password) {
    throw new Error("AuthRepository.signInWithPassword() must be implemented");
  }

  /**
   * Выход из аккаунта.
   * @returns {Promise<void>}
   */
  async signOut() {
    throw new Error("AuthRepository.signOut() must be implemented");
  }

  /**
   * Проверяет, является ли текущий пользователь админом.
   * @returns {Promise<boolean>}
   */
  async isAdmin() {
    throw new Error("AuthRepository.isAdmin() must be implemented");
  }

  /**
   * Подписка на изменения пользователя (вход/выход).
   * @param {(user: AuthUser | null) => void} cb
   */
  onAuthChange(cb) {
    throw new Error("AuthRepository.onAuthChange() must be implemented");
  }
}