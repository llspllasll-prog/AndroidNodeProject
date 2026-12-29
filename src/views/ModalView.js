// @ts-check

import { NodeSize } from "../domain/enums.js";

/**
 * View для модалки редактирования/добавления ноды.
 *
 * Отвечает только за DOM: открыть/закрыть, прочитать форму, показать превью вложения.
 * Не знает про сервисы и правила — вызывающий код (AdminController) решает, что делать с данными.
 */
export class ModalView {
  constructor() {
    this.back = /** @type {HTMLElement} */ (document.getElementById("modal-back"));
    this.title = /** @type {HTMLElement} */ (document.getElementById("modal-title"));
    this.fId = /** @type {HTMLInputElement} */ (document.getElementById("f-id"));
    this.fTitle = /** @type {HTMLInputElement} */ (document.getElementById("f-title"));
    this.fSub = /** @type {HTMLInputElement} */ (document.getElementById("f-sub"));
    this.fTask = /** @type {HTMLTextAreaElement} */ (document.getElementById("f-task"));
    this.fSkill = /** @type {HTMLTextAreaElement} */ (document.getElementById("f-skill"));
    this.fSize = /** @type {HTMLSelectElement} */ (document.getElementById("f-size"));
    this.fColor = /** @type {HTMLSelectElement} */ (document.getElementById("f-color"));
    this.fParents = /** @type {HTMLInputElement} */ (document.getElementById("f-parents"));
    this.fParentsMode = /** @type {HTMLSelectElement} */ (document.getElementById("f-parents-mode"));
    this.fAttach = /** @type {HTMLInputElement} */ (document.getElementById("f-attach"));
    this.fAttachPreview = /** @type {HTMLElement} */ (document.getElementById("f-attach-preview"));
    this.fAttachClear = /** @type {HTMLButtonElement} */ (document.getElementById("f-attach-clear"));
    this.btnDelete = /** @type {HTMLButtonElement} */ (document.getElementById("modal-delete"));
    this.btnOk = /** @type {HTMLButtonElement} */ (document.getElementById("modal-ok"));
    this.btnCancel = /** @type {HTMLButtonElement} */ (document.getElementById("modal-cancel"));

    this.mode = "add";
    this.editingId = null;
    this.addParent = null;

    // Колбэки, которые назначит AdminController
    /** @type {((formData: Object) => void) | null} */
    this.onSubmit = null;
    /** @type {((id: string) => void) | null} */
    this.onDelete = null;

    this._bind();
  }

  /** @private */
  _bind() {
    this.btnCancel.addEventListener("click", () => this.close());
    this.btnOk.addEventListener("click", () => {
      if (!this.onSubmit) return;
      this.onSubmit(this.getFormData());
    });
    this.btnDelete.addEventListener("click", () => {
      if (!this.onDelete) return;
      const id = this.btnDelete.dataset.id || this.editingId;
      this.close();
      this.onDelete(id);
    });
    this.fAttach.addEventListener("input", () => this._renderAttachPreview(this.fAttach.value.trim()));
    this.fAttachClear.addEventListener("click", () => {
      this.fAttach.value = "";
      this._renderAttachPreview("");
    });
  }

  /**
   * Открыть модалку.
   * @param {"add" | "edit"} mode
   * @param {string | import("../domain/Node.js").Node} payload
   */
  open(mode, payload) {
    this.mode = mode;
    this.editingId = null;
    this.addParent = null;

    if (mode === "add") {
      this.addParent = /** @type {string} */ (payload);
      this.title.textContent = "Добавить ноду от " + this.addParent;
      this.fId.readOnly = false;
      this.fId.value = "";
      this.fTitle.value = "";
      this.fSub.value = "";
      this.fTask.value = "";
      this.fSkill.value = "";
      this.fSize.value = NodeSize.SMALL;
      this.fColor.value = "#a7ff00";
      this.fParents.value = this.addParent || "";
      this.fParentsMode.value = "all";
      this.btnDelete.style.display = "none";
      this.btnDelete.dataset.id = "";
      this._renderAttachPreview("");
    } else {
      const node = /** @type {import("../domain/Node.js").Node} */ (payload);
      this.editingId = node.id;
      this.title.textContent = "Редактировать: " + node.id;
      this.fId.value = node.id;
      this.fId.readOnly = true;
      this.fTitle.value = node.title || "";
      this.fSub.value = node.sub || "";
      this.fTask.value = node.task || "";
      this.fSkill.value = node.skill || "";
      this.fSize.value = node.size || NodeSize.SMALL;
      const allowedColors = ["#ffd700", "#ffad00", "#ff4200", "#a7ff00"];
      this.fColor.value = allowedColors.includes((node.color || "").toLowerCase())
        ? node.color.toLowerCase()
        : "#ffd700";
      this.fParents.value = (node.parents || []).join(", ");
      // parentsMode: "any" → "any", иначе "all"
      this.fParentsMode.value = node.parentsMode === "any" ? "any" : "all";
      this.btnDelete.style.display = (node.id === "ROOT") ? "none" : "";
      this.btnDelete.dataset.id = node.id;
      this.fAttach.value = (node.attachment && node.attachment.path) ? node.attachment.path : "";
      this._renderAttachPreview(this.fAttach.value);
    }

    this.back.classList.add("visible");
  }

  close() {
    this.back.classList.remove("visible");
    this.fId.readOnly = false;
  }

  /**
   * Собрать данные формы в объект.
   * @returns {Object}
   */
    getFormData() {
    const id = this.fId.value.trim();
    const title = this.fTitle.value.trim();
    const parents = this.fParents.value.split(",").map(s => s.trim()).filter(Boolean);
    const parentsMode = this.fParentsMode.value === "any" ? "any" : "all";
    const size = this.fSize.value;
    const allowedColors = ["#ffd700", "#ffad00", "#ff4200", "#a7ff00"];
    let color = (this.fColor.value || "").trim().toLowerCase();
    if (!allowedColors.includes(color)) color = "#ffd700";

    const attachPath = (this.fAttach.value || "").trim();
    let attachment = null;
    if (attachPath) {
      attachment = {
        path: attachPath,
        name: attachPath.split("/").pop() || attachPath,
        type: /^https?:\/\//i.test(attachPath)
          ? "url"
          : (/\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(attachPath) ? "image" : "file"),
      };
    }

    return {
      mode: this.mode,
      id,
      title,
      sub: this.fSub.value.trim(),
      task: this.fTask.value.trim(),
      skill: this.fSkill.value.trim(),
      size,
      color,
      parents,
      parentsMode,
      attachment,
    };
  }

  /**
   * Показать сообщение (например, валидация).
   * @param {string} text
   */
  showMessage(text) {
    alert(text);
  }

  /** @private */
  _renderAttachPreview(path) {
    this.fAttachPreview.innerHTML = "";
    if (!path) {
      this.fAttachClear.style.display = "none";
      return;
    }
    if (/\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(path)) {
      const img = document.createElement("img");
      img.src = path;
      img.alt = "";
      img.onerror = () => {
        this.fAttachPreview.innerHTML = "";
        const err = document.createElement("div");
        err.className = "file-link";
        err.textContent = "⚠ файл не найден: " + path;
        this.fAttachPreview.appendChild(err);
      };
      this.fAttachPreview.appendChild(img);
    } else {
      const a = document.createElement("a");
      a.href = path;
      a.target = "_blank";
      a.rel = "noopener";
      a.className = "file-link";
      a.textContent = "📎 " + path;
      this.fAttachPreview.appendChild(a);
    }
    this.fAttachClear.style.display = "";
  }
}