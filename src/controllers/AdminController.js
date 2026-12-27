// @ts-check

/**
 * Контроллер админ-операций.
 *
 * CRUD нод, кольца, студенты.
 */
export class AdminController {
  /**
   * @param {Object} deps
   * @param {import("../services/TreeService.js").TreeService} deps.treeService
   * @param {import("../services/AuthService.js").AuthService} deps.authService
   * @param {import("../services/BalanceService.js").BalanceService} deps.balanceService
   * @param {import("../store/TreeStore.js").TreeStore} deps.treeStore
   * @param {import("../views/ModalView.js").ModalView} deps.modalView
   * @param {import("../views/StudentsView.js").StudentsView} deps.studentsView
   */
  constructor({ treeService, authService, balanceService, treeStore, modalView, studentsView }) {
    this.treeService = treeService;
    this.authService = authService;
    this.balanceService = balanceService;
    this.treeStore = treeStore;
    this.modalView = modalView;
    this.studentsView = studentsView;
  }

  /**
   * Открыть модалку добавления ноды.
   * @param {string} parentId
   */
  openAddModal(parentId) {
    if (!this.authService.isAdmin()) return;
    this.modalView.open("add", parentId);
  }

  /**
   * Открыть модалку редактирования ноды.
   * @param {string} nodeId
   */
  openEditModal(nodeId) {
    if (!this.authService.isAdmin()) return;
    const node = this.treeStore.getTree().getNode(nodeId);
    if (!node) return;
    this.modalView.open("edit", node);
  }

  /**
   * Сохранить ноду (из модалки).
   * @param {Object} formData
   */
  async saveNode(formData) {
    if (!this.authService.isAdmin()) return;

    const tree = this.treeStore.getTree();
    const { mode, id, title, sub, task, skill, size, color, parents, attachment } = formData;

    if (mode === "add") {
      if (tree.getNode(id)) {
        this.modalView.showMessage("ID уже существует");
        return;
      }
      // Создаём ноду
      const { Node } = await import("../domain/Node.js");
      const node = new Node({ id, title, sub, task, skill, size, color, parents, attachment });
      tree.addNode(node);
    } else if (mode === "edit") {
      const node = tree.getNode(id);
      if (!node) return;
      node.title = title;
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
    this.treeStore.notify();
    this.modalView.close();
  }

  /**
   * Удалить ноду.
   * @param {string} id
   */
  async deleteNode(id) {
    if (!this.authService.isAdmin()) return;
    const tree = this.treeStore.getTree();
    if (id === "ROOT") return;
    if (tree.childrenOf(id).length > 0) {
      this.modalView.showMessage("Нельзя удалить: есть дочерние ноды.");
      return;
    }
    tree.removeNode(id);
    tree.buildLinks();
    await this.treeService.saveNodes(tree);
    this.treeStore.notify();
  }

  /**
   * Открыть модалку студентов.
   */
  async openStudentsModal() {
    if (!this.authService.isAdmin()) return;
    const list = await this.balanceService.listAll();
    this.studentsView.open(list);
  }

  /**
   * Начислить очки.
   * @param {string} email
   * @param {number} delta
   */
  async addPoints(email, delta) {
    if (!this.authService.isAdmin()) return;
    await this.balanceService.adminAddPoints(email, delta);
  }
}