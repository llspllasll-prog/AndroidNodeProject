// @ts-check

import { Role } from "../domain/enums.js";

/**
 * View для панели управления (#controls).
 *
 * Отвечает только за DOM: показать/скрыть кнопки по роли, обновить статус,
 * прочитать форму входа, вызвать колбэки.
 */
export class ControlsView {
  constructor() {
    this.statusEl = document.getElementById("auth-status");
    this.btnLogin = document.getElementById("btn-login");
    this.btnLogout = document.getElementById("btn-logout");
    this.emailEl = /** @type {HTMLInputElement} */ (document.getElementById("auth-email"));
    this.passEl = /** @type {HTMLInputElement} */ (document.getElementById("auth-pass"));
    this.balanceEl = document.getElementById("balance");
    this.btnTheme = document.getElementById("btn-theme");

    this.adminButtons = [
      "btn-add-node", "btn-ring-new", "btn-ring-del", "btn-ring-big",
      "btn-ring-circle", "btn-ring-custom", "btn-reset-pos", "btn-save-pos",
      "btn-export-pos", "btn-import-pos", "btn-students-progress",
    ];

    // Колбэки
    /** @type {((email: string, pass: string) => void) | null} */
    this.onLoginSubmit = null;
    /** @type {(() => void) | null} */
    this.onLogoutClick = null;
    /** @type {(() => void) | null} */
    this.onThemeClick = null;

    this._bind();
  }

  /** @private */
  _bind() {
    if (this.btnLogin) {
      this.btnLogin.addEventListener("click", () => {
        if (!this.onLoginSubmit) return;
        const email = (this.emailEl.value || "").trim().toLowerCase();
        const pass = this.passEl.value;
        if (!email || !pass) {
          this.showMessage("Введи email и пароль");
          return;
        }
        this.onLoginSubmit(email, pass);
      });
    }
    if (this.btnLogout) {
      this.btnLogout.addEventListener("click", () => {
        if (this.onLogoutClick) this.onLogoutClick();
      });
    }
    if (this.btnTheme) {
      this.btnTheme.addEventListener("click", () => {
        if (this.onThemeClick) this.onThemeClick();
      });
    }
  }

  /**
   * Обновить UI по состоянию авторизации.
   * @param {import("../store/AuthStore.js").AuthStore} authStore
   */
  renderAuth(authStore) {
    const role = authStore.getRole();
    const user = authStore.getUser();

    const loggedIn = !!user && !!user.email && !user.isAnonymous;
    const isAdmin = role === Role.ADMIN;
    const isGuest = role === Role.GUEST;

    if (this.statusEl) {
      if (isAdmin) this.statusEl.textContent = "вы вошли как " + (user?.email || "admin");
      else if (loggedIn) this.statusEl.textContent = "вы вошли как " + user?.email;
      else if (isGuest) this.statusEl.textContent = "режим просмотра (гость)";
      else this.statusEl.textContent = "не авторизован (гость)";
    }

    if (this.btnLogin) this.btnLogin.style.display = loggedIn ? "none" : "";
    if (this.btnLogout) this.btnLogout.style.display = loggedIn ? "" : "none";

    this.adminButtons.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = isAdmin ? "" : "none";
    });

    ["btn-reset", "btn-demo"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = isAdmin ? "" : "none";
    });

    if (this.balanceEl) {
      this.balanceEl.style.display = (loggedIn && !isAdmin) ? "" : "none";
      this.balanceEl.textContent = "Очки: " + (authStore.points ?? 0);
    }
  }

  /**
   * Обновить текст кнопки темы.
   * @param {"dark" | "light"} theme
   */
  renderThemeButton(theme) {
    if (this.btnTheme) {
      this.btnTheme.textContent = "Тема: " + (theme === "dark" ? "тёмная" : "светлая");
    }
  }

  /**
   * @param {string} text
   */
  showMessage(text) {
    alert(text);
  }
}