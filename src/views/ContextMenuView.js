// @ts-check

/**
 * View для контекстного меню (правый клик по ноде).
 *
 * Показывает список действий в точке (x, y).
 * Закрывается по клику вне меню, по Esc, или при выборе пункта.
 */
export class ContextMenuView {
    constructor() {
        /** @type {HTMLElement | null} */
        this.el = null;
        /** @type {(() => void) | null} */
        this._closeHandler = null;
    }

    /**
     * Показать меню.
     * @param {number} x — clientX
     * @param {number} y — clientY
     * @param {Array<{ label: string, action: () => void, danger?: boolean, disabled?: boolean }>} items
     */
    show(x, y, items) {
        this.hide();

        const menu = document.createElement("div");
        menu.className = "context-menu";
        menu.style.cssText = `
      position: fixed;
      z-index: 400;
      background: var(--modal-bg);
      border: 1px solid var(--modal-border);
      border-radius: 8px;
      box-shadow: var(--shadow-modal);
      padding: 6px;
      min-width: 180px;
      font-size: 13px;
      color: var(--fg);
    `;

        items.forEach(item => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = item.label;
            btn.disabled = !!item.disabled;
            btn.style.cssText = `
        display: block;
        width: 100%;
        text-align: left;
        padding: 6px 10px;
        border: none;
        background: none;
        color: ${item.danger ? "#ff8a8a" : "var(--fg)"};
        cursor: ${item.disabled ? "not-allowed" : "pointer"};
        font-size: 13px;
        border-radius: 4px;
        opacity: ${item.disabled ? "0.5" : "1"};
      `;
            btn.addEventListener("mouseenter", () => {
                if (!item.disabled) btn.style.background = "var(--btn-hover)";
            });
            btn.addEventListener("mouseleave", () => {
                btn.style.background = "none";
            });
            btn.addEventListener("click", () => {
                if (item.disabled) return;
                this.hide();
                item.action();
            });
            menu.appendChild(btn);
        });

        document.body.appendChild(menu);

        // Позиционирование: не выходить за экран
        const rect = menu.getBoundingClientRect();
        const maxX = window.innerWidth - rect.width - 8;
        const maxY = window.innerHeight - rect.height - 8;
        menu.style.left = Math.min(x, maxX) + "px";
        menu.style.top = Math.min(y, maxY) + "px";

        this.el = menu;

        const closeOnOutside = (e) => {
            if (this.el && !this.el.contains(/** @type {Node} */(e.target))) {
                this.hide();
            }
        };
        this._closeHandler = closeOnOutside;
        setTimeout(() => {
            document.addEventListener("mousedown", closeOnOutside);
            document.addEventListener("keydown", (e) => {
                if (e.key === "Escape") this.hide();
            });
        }, 0);
    }

    hide() {
        if (this.el && this.el.parentNode) {
            this.el.parentNode.removeChild(this.el);
        }
        this.el = null;
        if (this._closeHandler) {
            document.removeEventListener("mousedown", this._closeHandler);
            this._closeHandler = null;
        }
    }
}