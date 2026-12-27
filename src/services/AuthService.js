// @ts-check

import { Role } from "../domain/enums.js";

/**
 * Сервис аутентификации.
 *
 * Знает:
 * - как получить текущего пользователя (через AuthRepository)
 * - как определить роль (гость / студент / админ)
 * - как войти / выйти
 *
 * Не знает:
 * - про DOM (не показывает alert)
 * - про другие сервисы
 *
 * Возвращает результат, а показ ошибок — задача Controller/View.
 */
export class AuthService {
  /**
   * @param {import("../repositories/AuthRepository.js").AuthRepository} authRepo
   */
  constructor(authRepo) {
    /** @type {import("../repositories/AuthRepository.js").AuthRepository} */
    this.authRepo = authRepo;

    /** @type {import("../repositories/AuthRepository.js").AuthUser | null} */
    this.user = null;

    /** @type {boolean} */
    this.admin = false;

    /** @type {Array<(user: import("../repositories/AuthRepository.js").AuthUser | null, role: string) => void>} */
    this.listeners = [];
  }

  /**
   * Инициализация: загрузить текущего пользователя,
   * если нет — войти анонимно (гость),
   * определить, админ ли он.
   *
   * Вызывается один раз при старте приложения.
   */
  async init() {
    // 1. Попытаться получить текущего пользователя
    this.user = await this.authRepo.currentUser();

    // 2. Если нет — войти анонимно (гость)
    if (!this.user) {
      this.user = await this.authRepo.signInAnonymously();
    }

    // 3. Определить, админ ли
    this.admin = await this.authRepo.isAdmin();

    // 4. Подписаться на изменения (вход/выход в другом табе)
    this.authRepo.onAuthChange(async (user) => {
      this.user = user;
      this.admin = await this.authRepo.isAdmin();
      this._emit();
    });

    this._emit();
  }

  /**
   * Возвращает текущую роль пользователя.
   * @returns {string} — одно из значений Role
   */
  currentRole() {
    if (!this.user) return Role.GUEST;
    if (this.admin) return Role.ADMIN;
    if (this.user.isAnonymous) return Role.GUEST;
    return Role.STUDENT;
  }

  /**
   * Является ли текущий пользователь гостем.
   * @returns {boolean}
   */
  isGuest() {
    return this.currentRole() === Role.GUEST;
  }

  /**
   * Является ли текущий пользователь админом.
   * @returns {boolean}
   */
  isAdmin() {
    return this.currentRole() === Role.ADMIN;
  }

  /**
   * Вход по email и паролю.
   * @param {string} email
   * @param {string} password
   * @returns {Promise<{ ok: boolean, error?: string }>}
   */
  async login(email, password) {
    try {
      const user = await this.authRepo.signInWithPassword(email, password);
      this.user = user;
      this.admin = await this.authRepo.isAdmin();
      this._emit(); // ← обязательно
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Ошибка входа" };
    }
  }

  /**
   * Выход из аккаунта.
   * После выхода — снова войти анонимно (гость).
   */
  async logout() {
    await this.authRepo.signOut();
    this.user = await this.authRepo.signInAnonymously();
    this.admin = false;
    this._emit();
  }

  /**
   * Подписка на изменение пользователя/роли.
   * @param {(user: import("../repositories/AuthRepository.js").AuthUser | null, role: string) => void} cb
   */
  onChange(cb) {
    this.listeners.push(cb);
  }

  /**
   * Уведомить подписчиков.
   * @private
   */
  _emit() {
    const role = this.currentRole();
    this.listeners.forEach(cb => cb(this.user, role));
  }
}