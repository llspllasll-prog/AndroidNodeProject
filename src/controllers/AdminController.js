// @ts-check

import { Node } from "../domain/Node.js";

/**
 * Контроллер админ-операций.
 *
 * CRUD нод, работа с кольцами, сброс/демо прогресса, студенты.
 */
export class AdminController {
  /**
   * @param {Object} deps
   * @param {any} deps.treeService
   * @param {any} deps.authService
   * @param {any} deps.balanceService
   * @param {any} deps.treeStore
   * @param {any} deps.modalView
   * @param {any} deps.studentsView
   */
  constructor({ treeService, authService, balanceService, treeStore, modalView, studentsView }) {
    this.treeService = treeService;
    this.authService = authService;
    this.balanceService = balanceService;
    this.treeStore = treeStore;
    this.modalView = modalView;
    this.studentsView = studentsView;

    // Подписка на сабмит и удаление из модалки
    this.modalView.onSubmit = (formData) => this.saveNode(formData);
    this.modalView.onDelete = (id) => this.deleteNode(id);
  }

  // ============================================================
  // Ноды
  // ============================================================

  openAddModal(parentId) {
    if (!this.authService.isAdmin()) return;
    this.modalView.open("add", parentId);
  }

  openEditModal(nodeId) {
    if (!this.authService.isAdmin()) return;
    const node = this.treeStore.getTree().getNode(nodeId);
    if (!node) return;
    this.modalView.open("edit", node);
  }

  /**
   * Сохранить ноду из модалки.
   * @param {Object} formData
   */
  async saveNode(formData) {
    if (!this.authService.isAdmin()) return;

    const tree = this.treeStore.getTree();
    const { mode, id, title, sub, task, skill, size, color, parents, attachment } = formData;

    if (!id) { this.modalView.showMessage("Укажи ID"); return; }

    // Валидация родителей
    for (const p of parents) {
      if (p === id) { this.modalView.showMessage("Узел не может быть родителем сам себе."); return; }
      if (!tree.getNode(p)) { this.modalView.showMessage("Родитель не найден: " + p); return; }
      const desc = tree.descendantsOf(id);
      if (desc.includes(p)) { this.modalView.showMessage("Цикл: " + p + " является потомком " + id); return; }
    }

    if (mode === "add") {
      if (tree.getNode(id)) { this.modalView.showMessage("ID уже существует"); return; }
      const parent = tree.getNode(parents[0]);
      let pos = [1200, 1200];
      if (parent) pos = [parent.pos[0] + 160, parent.pos[1] + 60];

      const node = new Node({ id, title, sub, task, skill, size, color, parents, pos, attachment });
      tree.addNode(node);
    } else if (mode === "edit") {
      const node = tree.getNode(id);
      if (!node) return;
      node.title = title || node.title;
      node.sub = sub;
      node.task = task;
      node.skill = skill;
      node.size = size;
      node.color = color;
      node.parents = parents;
      node.attachment = attachment;
    }

    tree.buildLinks();
    tree.enforceConsistency();
    tree.recalcAvailable();

    await this.treeService.saveNodes(tree);
    await this.treeService.saveProgress(tree);

    this.treeStore.notify();
    this.modalView.close();
  }

  async deleteNode(id) {
    if (!this.authService.isAdmin()) return;
    if (id === "ROOT") return;

    const tree = this.treeStore.getTree();
    if (tree.childrenOf(id).length > 0) {
      this.modalView.showMessage("Нельзя удалить: есть дочерние ноды.");
      return;
    }

    // Убираем из колец
    tree.rings.forEach(r => {
      r.small = r.small.filter(s => s !== id);
      if (r.exit === id) r.exit = null;
      if (r.big === id) r.big = null;
      if (Array.isArray(r.bigParents)) r.bigParents = r.bigParents.filter(p => p !== id);
    });

    tree.removeNode(id);
    tree.buildLinks();
    tree.enforceConsistency();
    tree.recalcAvailable();

    await this.treeService.saveNodes(tree);
    await this.treeService.saveRings(tree);
    await this.treeService.saveProgress(tree);

    this.treeStore.notify();
  }

  // ============================================================
  // Кольца (минимально — потом расширим)
  // ============================================================

  createRingFromSelection() {
    if (!this.authService.isAdmin()) return;
    const selected = [...this.treeStore.getSelected()].filter(id => this.treeStore.getTree().getNode(id));
    if (selected.length < 2) {
      alert("Выдели минимум 2 ноды, чтобы создать кольцо.");
      return;
    }
    // TODO: перенести логику из app.js
    alert("Создание кольца: TODO (логика из app.js)");
  }

  deleteRingFromSelection() {
    if (!this.authService.isAdmin()) return;
    // TODO
    alert("Удаление кольца: TODO");
  }

  assignBigFromSelection() {
    if (!this.authService.isAdmin()) return;
    // TODO
    alert("Назначить big: TODO");
  }

  setRingShape(shape) {
    if (!this.authService.isAdmin()) return;
    // TODO
    alert("Форма кольца: TODO (" + shape + ")");
  }

  // ============================================================
  // Прогресс
  // ============================================================

  async resetProgress() {
    if (!this.authService.isAdmin()) return;
    const tree = this.treeStore.getTree();
    for (const n of tree.allNodes()) {
      tree.setStatus(n.id, n.id === "ROOT" ? "mastered" : "locked");
    }
    tree.recalcAvailable();
    await this.treeService.saveProgress(tree);
    this.treeStore.notify();
  }

  async demoAll() {
    if (!this.authService.isAdmin()) return;
    const tree = this.treeStore.getTree();
    for (const n of tree.allNodes()) {
      tree.setStatus(n.id, "mastered");
    }
    await this.treeService.saveProgress(tree);
    this.treeStore.notify();
  }

  // ============================================================
  // Студенты
  // ============================================================

  async openStudentsModal() {
    if (!this.authService.isAdmin()) return;
    const list = await this.balanceService.listAll();
    this.studentsView.open(list);
  }

  async addPoints(email, delta) {
    if (!this.authService.isAdmin()) return;
    await this.balanceService.adminAddPoints(email, delta);
  }
}