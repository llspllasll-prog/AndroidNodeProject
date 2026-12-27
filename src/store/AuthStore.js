// @ts-check

import { Role } from "../domain/enums.js";

/**
 * Store для аутентификации.
 *
 * Хранит:
 * - текущего пользователя (id, email, isAnonymous)
 * - роль (guest / student / admin)
 * - баланс очков
 *
 * Уведомляет подписчиков при изменении.
 */
export class AuthStore {
  constructor() {
    /** @type {import("../repositories/AuthRepository.js").AuthUser | null} */
    this.user = null;

    /** @type {string} */
    this.role = Role.GUEST;

    /** @type {number} */
    this.points = 0;

    /** @type {Set<() => void>} */
    this.listeners = new Set();
  }

  /**
   * @param {() => void} cb
   * @returns {() => void}
   */
  subscribe(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /**
   * @private
   */
  _emit() {
    this.listeners.forEach(cb => cb());
  }

  /**
   * Установить пользователя и роль.
   * @param {import("../repositories/AuthRepository.js").AuthUser | null} user
   * @param {string} role
   */
  setUser(user, role) {
    this.user = user;
    this.role = role;
    this._emit();
  }

  /**
   * Установить баланс.
   * @param {number} points
   */
  setPoints(points) {
    this.points = points;
    this._emit();
  }

  /**
   * @returns {string}
   */
  getRole() {
    return this.role;
  }

  /**
   * @returns {boolean}
   */
  isGuest() {
    return this.role === Role.GUEST;
  }

  /**
   * @returns {boolean}
   */
  isAdmin() {
    return this.role === Role.ADMIN;
  }

  /**
   * @returns {boolean}
   */
  isStudent() {
    return this.role === Role.STUDENT;
  }

  /**
   * @returns {import("../repositories/AuthRepository.js").AuthUser | null}
   */
  getUser() {
    return this.user;
  }
}