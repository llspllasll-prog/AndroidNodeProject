// @ts-check

/**
 * View для поиска по заголовку/ID.
 */
export class SearchView {
  constructor() {
    this.input = /** @type {HTMLInputElement} */ (document.getElementById("search-input"));
    this.results = /** @type {HTMLElement} */ (document.getElementById("search-results"));

    /** @type {((query: string) => void) | null} */
    this.onQueryChange = null;
    /** @type {((id: string) => void) | null} */
    this.onSelect = null;

    this._bind();
  }

  /** @private */
  _bind() {
    if (!this.input) return;
    this.input.addEventListener("input", () => {
      if (this.onQueryChange) this.onQueryChange(this.input.value);
    });
    this.input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const first = this.results.querySelector(".sr-item");
        if (first && this.onSelect) {
          const id = first.getAttribute("data-id");
          if (id) this.onSelect(id);
          this.hide();
        }
      }
      if (e.key === "Escape") {
        this.input.value = "";
        this.hide();
      }
    });
    document.addEventListener("mousedown", (e) => {
      if (this.results && !this.results.contains(/** @type {Node} */ (e.target)) && e.target !== this.input) {
        this.hide();
      }
    });
  }

  /**
   * Показать список результатов.
   * @param {import("../domain/Node.js").Node[]} nodes
   */
  renderResults(nodes) {
    if (!this.results) return;
    this.results.innerHTML = "";
    if (!nodes || nodes.length === 0) {
      this.results.classList.remove("visible");
      return;
    }
    nodes.forEach(n => {
      const item = document.createElement("div");
      item.className = "sr-item";
      item.setAttribute("data-id", n.id);
      item.innerHTML = `${this._escape(n.title || n.id)}<span class="sr-id">${this._escape(n.id)}</span>`;
      item.addEventListener("click", () => {
        if (this.onSelect) this.onSelect(n.id);
        this.hide();
      });
      this.results.appendChild(item);
    });
    this.results.classList.add("visible");
  }

  hide() {
    if (this.results) this.results.classList.remove("visible");
  }

  /** @private */
  _escape(s) {
    return String(s).replace(/[&<>"']/g, c =>
      ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])
    );
  }
}