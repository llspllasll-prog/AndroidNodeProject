// @ts-check

/**
 * View для модалки «Прогресс студентов».
 */
export class StudentsView {
  constructor() {
    this.back = /** @type {HTMLElement} */ (document.getElementById("students-modal-back"));
    this.body = /** @type {HTMLElement} */ (document.getElementById("students-progress-body"));
    this.btnClose = document.getElementById("students-modal-close");
    this.emailInput = /** @type {HTMLInputElement} */ (document.getElementById("pts-email"));
    this.deltaInput = /** @type {HTMLInputElement} */ (document.getElementById("pts-delta"));
    this.btnAddPoints = document.getElementById("btn-add-points-manual");

    this.searchInput = /** @type {HTMLInputElement | null} */ (document.getElementById("students-search"));
    this.btnToggle = /** @type {HTMLButtonElement | null} */ (document.getElementById("btn-students-toggle"));

    /** @type {Array<{email: string, balance: number, spent: number, points: number}>} */
    this._allRows = [];
    /** @type {boolean} */
    this._collapsed = false;

    /** @type {((email: string, delta: number) => void) | null} */
    this.onAddPoints = null;

    this.onResetProgress = null;

    this._bind();
  }

  /** @private */
  _bind() {
    if (this.btnClose) {
      this.btnClose.addEventListener("click", () => this.close());
    }
    if (this.back) {
      this.back.addEventListener("mousedown", (e) => {
        if (e.target === this.back) this.close();
      });
    }
    if (this.btnAddPoints) {
      this.btnAddPoints.addEventListener("click", () => {
        if (!this.onAddPoints) return;
        const email = (this.emailInput.value || "").trim().toLowerCase();
        const delta = parseInt(this.deltaInput.value, 10);
        if (!email) { alert("Укажи email"); return; }
        if (!delta || isNaN(delta) || delta <= 0) { alert("Укажи положительное число"); return; }
        this.onAddPoints(email, delta);
        this.emailInput.value = "";
        this.deltaInput.value = "1";
      });
    }

    if (this.searchInput) {
      this.searchInput.addEventListener("input", () => {
        this._renderFiltered();
      });
    }

    if (this.btnToggle) {
      this.btnToggle.addEventListener("click", () => {
        this._collapsed = !this._collapsed;
        if (this.body) {
          this.body.style.display = this._collapsed ? "none" : "";
        }
        this.btnToggle.textContent = this._collapsed ? "Развернуть" : "Свернуть";
      });
    }
  }

  /**
   * Открыть модалку и отрисовать список.
   * @param {Array<{email: string, balance: number, spent: number, points: number}>} list
   */
  open(list) {
    this._allRows = list || [];
    this.back.classList.add("visible");
    if (this.searchInput) this.searchInput.value = "";
    this._collapsed = false;
    if (this.body) this.body.style.display = "";
    if (this.btnToggle) this.btnToggle.textContent = "Свернуть";
    this._renderFiltered();
  }

  close() {
    this.back.classList.remove("visible");
  }

  /**
   * Перерисовать таблицу с учётом поиска.
   */
  _renderFiltered() {
    const q = this.searchInput ? this.searchInput.value.trim().toLowerCase() : "";
    let rows = this._allRows;
    if (q) {
      rows = rows.filter(r => (r.email || "").toLowerCase().includes(q));
    }
    this.render(rows);
  }

  /**
   * Отрисовать таблицу студентов.
   * @param {Array<{email: string, balance: number, spent: number, points: number}>} list
   */
  render(list) {
    if (!this.body) return;
    if (!list || list.length === 0) {
      this.body.textContent = this._allRows.length === 0
        ? "Пока нет пользователей."
        : "Ничего не найдено.";
      return;
    }

    const table = document.createElement("table");
    table.innerHTML = `
      <thead>
        <tr>
          <th>Email</th>
          <th>Баланс</th>
          <th>Потрачено</th>
          <th>Начислено</th>
          <th>Действия</th>
        </tr>
      </thead>
      <tbody></tbody>
    `;
    const tbody = table.querySelector("tbody");

    list.forEach(row => {
      const tr = document.createElement("tr");
      tr.className = "student-row";
      tr.dataset.email = row.email || "";

      const tdEmail = document.createElement("td");
      tdEmail.className = "sp-email";
      tdEmail.textContent = row.email || "—";

      const tdBal = document.createElement("td");
      tdBal.className = "sp-count";
      tdBal.textContent = String(row.balance ?? 0);

      const tdSpent = document.createElement("td");
      tdSpent.textContent = String(row.spent ?? 0);

      const tdTotal = document.createElement("td");
      tdTotal.textContent = String(row.points ?? 0);

      const tdActions = document.createElement("td");
      tdActions.style.whiteSpace = "nowrap";

      const btnPlus = document.createElement("button");
      btnPlus.textContent = "+1";
      btnPlus.style.cssText = "padding:3px 8px;margin-right:4px;font-size:12px;";
      btnPlus.addEventListener("click", () => {
        if (this.onAddPoints) this.onAddPoints(row.email, +1);
      });

      const btnMinus = document.createElement("button");
      btnMinus.textContent = "−1";
      btnMinus.style.cssText = "padding:3px 8px;margin-right:4px;font-size:12px;";
      // Запрещаем списание, если баланс <= 0
      btnMinus.disabled = (row.balance ?? 0) <= 0;
      if (btnMinus.disabled) {
        btnMinus.title = "Недостаточно очков";
        btnMinus.style.opacity = "0.5";
        btnMinus.style.cursor = "not-allowed";
      }
      btnMinus.addEventListener("click", () => {
        if (this.onAddPoints) this.onAddPoints(row.email, -1);
      });

      const btnReset = document.createElement("button");
      btnReset.textContent = "Сбросить";
      btnReset.style.cssText = "padding:3px 8px;margin-left:4px;font-size:12px;";
      btnReset.addEventListener("click", () => {
        if (this.onResetProgress) this.onResetProgress(row.email);
      });
      tdActions.append(btnPlus, btnMinus, btnReset);
      tr.append(tdEmail, tdBal, tdSpent, tdTotal, tdActions);
      tbody.appendChild(tr);
    });

    this.body.innerHTML = "";
    this.body.appendChild(table);
  }

  /**
   * @param {string} text
   */
  showMessage(text) {
    alert(text);
  }
}