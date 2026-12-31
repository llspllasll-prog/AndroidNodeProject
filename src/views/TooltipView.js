// @ts-check

import { NodeStatus, NodeSize, Role } from "../domain/enums.js";

/**
 * View для тултипа (всплывающей подсказки при наведении на ноду).
 *
 * Отвечает только за показ/скрытие DOM-элемента.
 * Не знает про сервисы и правила — получает готовые данные.
 */
export class TooltipView {
  constructor() {
    this.el = /** @type {HTMLElement} */ (document.getElementById("tooltip"));
    this.hideTimer = null;
  }

  /**
   * Показать тултип для ноды.
   * @param {import("../domain/Node.js").Node} node
   * @param {string} status
   * @param {string} role
   * @param {MouseEvent} evt
   */
  show(node, status, role, evt) {

    // На устройствах без hover (тач) тултип не показываем
    if (window.matchMedia && window.matchMedia("(hover: none)").matches) return;

    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }

    const sizeName =
      node.size === NodeSize.BOSS ? "Хаб / большая (подтверждаемая)" :
        node.size === NodeSize.FORK ? "Развилка" :
          node.size === NodeSize.SKILL ? "Навык" :
            "Шаг";

    let statusText = "";
    if (status === NodeStatus.MASTERED) statusText = "✔ Пройдено";
    else if (status === NodeStatus.AVAILABLE) {
      if (role === Role.GUEST || role === Role.ADMIN) {
        statusText = "Доступно (кликните, чтобы подтвердить)";
      } else {
        statusText = "Доступно (открыть за 1 очко)";
      }
    } else {
      statusText = "Не выбрано";
    }

    let attHtml = "";
    const att = node.attachment;
    if (att && att.path) {
      const href = this._escape(att.path);
      const name = this._escape(att.name || att.path);
      if (att.type === "image" || this._isImagePath(att.path)) {
        attHtml = `
          <div class="tt-attach">
            <img src="${href}" alt="" style="max-width:180px;max-height:100px;border-radius:4px;margin-top:6px;display:block;">
            <a href="${href}" target="_blank" rel="noopener" class="tt-link">🖼 Открыть</a>
          </div>`;
      } else if (/^https?:\/\//i.test(att.path)) {
        attHtml = `
          <div class="tt-attach">
            <a href="${href}" target="_blank" rel="noopener" class="tt-link">🔗 Открыть: ${name}</a>
          </div>`;
      } else {
        attHtml = `
          <div class="tt-attach">
            <a href="${href}" download class="tt-link">📎 Скачать: ${name}</a>
          </div>`;
      }
    }

    this.el.innerHTML = `
      <div class="tt-title">${this._escape(node.title)}</div>
      <div class="tt-sub">${this._escape(node.sub)} · ${sizeName}${node.terminal ? " · конец ветки" : ""}</div>
      <div class="tt-task">Задание: ${this._escape(node.task)}</div>
      <div class="tt-skill">Навык: ${this._escape(node.skill)}</div>
      ${attHtml}
      <div class="tt-status ${status}">${statusText}</div>
    `;
    this.el.classList.add("visible");
    this.el.style.left = (evt.clientX + 16) + "px";
    this.el.style.top = (evt.clientY + 16) + "px";
  }

  /**
   * Скрыть тултип (с задержкой, чтобы можно было перевести курсор на него).
   */
  scheduleHide() {
    if (this.hideTimer) clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => this.hide(), 250);
  }

  /**
   * Скрыть сразу.
   */
  hide() {
    this.el.classList.remove("visible");
  }

  /**
   * Отменить запланированное скрытие (если курсор на тултипе).
   */
  cancelHide() {
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }

  /** @private */
  _escape(s) {
    return String(s).replace(/[&<>"']/g, c =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
    );
  }

  /** @private */
  _isImagePath(p) {
    return /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(p || "");
  }

  /**
 * Показать боковую панель с информацией о ноде.
 * @param {import("../domain/Node.js").Node} node
 * @param {string} status
 * @param {string} role
 */
  showSidebar(node, status, role) {
    let el = document.getElementById("node-info");
    if (!el) {
      el = document.createElement("div");
      el.id = "node-info";
      document.body.appendChild(el);
    }

    const sizeName =
      node.size === "boss" ? "Хаб / большая (подтверждаемая)" :
        node.size === "fork" ? "Развилка" :
          node.size === "skill" ? "Навык" :
            "Шаг";

    let statusText = "";
    if (status === "mastered") statusText = "✔ Пройдено";
    else if (status === "available") {
      if (role === "guest" || role === "admin") statusText = "Доступно (кликните, чтобы подтвердить)";
      else statusText = "Доступно (открыть за 1 очко)";
    } else statusText = "Не выбрано";

    let attHtml = "";
    const att = node.attachment;
    if (att && att.path) {
      const href = this._escape(att.path);
      const name = this._escape(att.name || att.path);
      if (att.type === "image" || this._isImagePath(att.path)) {
        attHtml = `
          <div class="ni-attach">
            <img src="${href}" alt="" style="max-width:100%;max-height:120px;border-radius:4px;margin-top:6px;display:block;">
            <a href="${href}" target="_blank" rel="noopener" class="ni-link">🖼 Открыть</a>
          </div>`;
      } else if (/^https?:\/\//i.test(att.path)) {
        attHtml = `
          <div class="ni-attach">
            <a href="${href}" target="_blank" rel="noopener" class="ni-link">🔗 Открыть: ${name}</a>
          </div>`;
      } else {
        attHtml = `
          <div class="ni-attach">
            <a href="${href}" download class="ni-link">📎 Скачать: ${name}</a>
          </div>`;
      }
    }

    el.innerHTML = `
      <button class="ni-close" type="button" aria-label="Закрыть">×</button>
      <div class="ni-title">${this._escape(node.title)}</div>
      <div class="ni-sub">${this._escape(node.sub)} · ${sizeName}${node.terminal ? " · конец ветки" : ""}</div>
      <div class="ni-task">Задание: ${this._escape(node.task)}</div>
      <div class="ni-skill">Навык: ${this._escape(node.skill)}</div>
      ${attHtml}
      <div class="ni-status ${status}">${statusText}</div>
    `;
    el.classList.add("visible");

    const btnClose = el.querySelector(".ni-close");
    if (btnClose) {
      btnClose.addEventListener("click", () => this.hideSidebar());
    }
  }

  hideSidebar() {
    const el = document.getElementById("node-info");
    if (el) el.classList.remove("visible");
  }

}