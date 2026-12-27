// @ts-check

/**
 * View для мобильного меню.
 *
 * Отвечает только за DOM: открыть/закрыть панель, показать/скрыть затемнение,
 * обработать свайпы.
 */
export class MobileMenuView {
  constructor() {
    this.btnToggle = document.getElementById("btn-menu-toggle");
    this.panel = document.getElementById("controls");
    this.backdrop = document.getElementById("menu-backdrop");

    this._bind();
  }

  /** @private */
  _bind() {
    if (this.btnToggle) {
      this.btnToggle.addEventListener("click", () => {
        if (this.panel?.classList.contains("open")) this.close();
        else this.open();
      });
    }
    if (this.backdrop) {
      this.backdrop.addEventListener("click", () => this.close());
    }

    // Свайп слева направо от левого края — открыть
    let touchStartX = 0, touchStartY = 0, touchActive = false;
    document.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      touchStartX = t.clientX;
      touchStartY = t.clientY;
      touchActive = t.clientX <= 30;
    }, { passive: true });

    document.addEventListener("touchend", (e) => {
      if (!touchActive) return;
      touchActive = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - touchStartX;
      const dy = Math.abs(t.clientY - touchStartY);
      if (dx > 60 && dy < 60) this.open();
    }, { passive: true });

    // Свайп влево внутри панели — закрыть
    let panelTouchX = 0;
    if (this.panel) {
      this.panel.addEventListener("touchstart", (e) => {
        if (e.touches.length !== 1) return;
        panelTouchX = e.touches[0].clientX;
      }, { passive: true });
      this.panel.addEventListener("touchend", (e) => {
        const t = e.changedTouches[0];
        if (t.clientX - panelTouchX < -60) this.close();
      }, { passive: true });
    }
  }

  open() {
    this.panel?.classList.add("open");
    this.backdrop?.classList.add("visible");
  }

  close() {
    this.panel?.classList.remove("open");
    this.backdrop?.classList.remove("visible");
  }
}