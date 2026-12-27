// @ts-check

/**
 * Контроллер аутентификации.
 *
 * Обрабатывает форму входа/выхода, вызывает AuthService,
 * обновляет AuthStore, просит View перерисоваться.
 */
export class AuthController {
  /**
   * @param {Object} deps
   * @param {import("../services/AuthService.js").AuthService} deps.authService
   * @param {import("../store/AuthStore.js").AuthStore} deps.authStore
   * @param {import("../views/ControlsView.js").ControlsView} deps.controlsView
   */
  constructor({ authService, authStore, controlsView }) {
    this.authService = authService;
    this.authStore = authStore;
    this.controlsView = controlsView;

    // Подписка на изменения AuthService
    this.authService.onChange((user, role) => {
      this.authStore.setUser(user, role);
    });

    // Подписка на Store: при изменении роли — обновить View
    this.authStore.subscribe(() => {
      this.controlsView.renderAuth(this.authStore);
    });

    // События от View
    this.controlsView.onLoginSubmit = (email, pass) => this.onLogin(email, pass);
    this.controlsView.onLogoutClick = () => this.onLogout();
  }

  /**
   * Инициализация при старте.
   */
  async init() {
    await this.authService.init();
  }

  /**
   * Вход.
   * @param {string} email
   * @param {string} password
   */
  async onLogin(email, password) {
    const res = await this.authService.login(email, password);
    if (!res.ok) {
      this.controlsView.showMessage("Ошибка входа: " + (res.error || "неизвестно"));
      return;
    }
    // После входа надо перезагрузить дерево под нового пользователя
    // (это делает main.js через TreeController или отдельный сценарий)
  }

  /**
   * Выход.
   */
  async onLogout() {
    await this.authService.logout();
  }
}