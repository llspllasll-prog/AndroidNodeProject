// @ts-check

import { NodeStatus } from "../domain/enums.js";

/**
 * Контроллер дерева.
 *
 * Обрабатывает события от TreeView (клик, drag, selection, zoom, pan),
 * вызывает сервисы, обновляет Store, просит View перерисоваться.
 *
 * Не рисует сам — только координирует.
 */
export class TreeController {
  /**
   * @param {Object} deps
   * @param {import("../services/ProgressService.js").ProgressService} deps.progressService
   * @param {import("../services/TreeService.js").TreeService} deps.treeService
   * @param {import("../services/AuthService.js").AuthService} deps.authService
   * @param {import("../store/TreeStore.js").TreeStore} deps.treeStore
   * @param {import("../views/TreeView.js").TreeView} deps.treeView
   */
  constructor({ progressService, treeService, authService, treeStore, treeView }) {
    this.progressService = progressService;
    this.treeService = treeService;
    this.authService = authService;
    this.treeStore = treeStore;
    this.treeView = treeView;

    // Подписываемся на Store: при любом изменении — перерисовать
    this.treeStore.subscribe(() => {
      this.treeView.render(this.treeStore.getTree(), this.treeStore.getSelected());
    });

    // Подписываемся на события View
    this._bindViewEvents();
  }

  /**
   * Подключить обработчики событий от View.
   * @private
   */
  _bindViewEvents() {
    this.treeView.onNodeClick = (id) => this.onNodeClick(id);
    this.treeView.onNodeDblClick = (id) => this.onNodeDblClick(id);
    this.treeView.onNodeDrag = (id, dx, dy) => this.onNodeDrag(id, dx, dy);
    this.treeView.onNodeDragEnd = () => this.onNodeDragEnd();
    this.treeView.onSelectionChange = (ids) => this.onSelectionChange(ids);
    this.treeView.onCanvasPan = (dx, dy) => this.onCanvasPan(dx, dy);
    this.treeView.onCanvasZoom = (factor, x, y) => this.onCanvasZoom(factor, x, y);
    this.treeView.onKey = (e) => this.onKey(e);
  }

  /**
   * Клик по ноде.
   * @param {string} id
   */
  async onNodeClick(id) {
    if (id === "ROOT") return;

    const tree = this.treeStore.getTree();
    const res = await this.progressService.toggle(tree, id);

    if (!res.ok) {
      this.treeView.showMessage(this._messageForReason(res.reason));
      return;
    }

    this.treeStore.notify();
  }

  /**
   * Двойной клик по ноде.
   * @param {string} id
   */
  onNodeDblClick(id) {
    if (!this.authService.isAdmin()) return;
    this.treeView.openEditModal(id);
  }

  /**
   * Перетаскивание ноды.
   * @param {string} id
   * @param {number} dx
   * @param {number} dy
   */
  onNodeDrag(id, dx, dy) {
    if (!this.authService.isAdmin()) return;

    const tree = this.treeStore.getTree();
    const node = tree.getNode(id);
    if (!node) return;

    node.pos = [node.pos[0] + dx, node.pos[1] + dy];
    this.treeView.updateNode(id);
    this.treeView.updateLinksFor(id);
  }

  /**
   * Конец перетаскивания.
   */
  async onNodeDragEnd() {
    if (!this.authService.isAdmin()) return;
    const tree = this.treeStore.getTree();
    await this.treeService.savePositions(tree);
  }

  /**
   * Изменение выделения.
   * @param {Set<string>} ids
   */
  onSelectionChange(ids) {
    this.treeStore.setSelected(ids);
  }

  /**
   * Панорама.
   * @param {number} dx
   * @param {number} dy
   */
  onCanvasPan(dx, dy) {
    this.treeView.pan(dx, dy);
  }

  /**
   * Зум.
   * @param {number} factor
   * @param {number} x
   * @param {number} y
   */
  onCanvasZoom(factor, x, y) {
    this.treeView.zoom(factor, x, y);
  }

  /**
   * Нажатие клавиши.
   * @param {KeyboardEvent} e
   */
  onKey(e) {
    if (!this.authService.isAdmin()) return;
    // TODO: rotateSelection, Ctrl+A, Escape
  }

  /**
   * Сообщение для причины отказа.
   * @param {string} reason
   * @returns {string}
   * @private
   */
  _messageForReason(reason) {
    switch (reason) {
      case "locked": return "Сначала пройди предпосылки.";
      case "no_points": return "Нет очков. Сдай задание — после проверки админ начислит очко.";
      case "already": return "Нода уже открыта.";
      case "has_mastered_descendants": return "Нельзя снять: есть пройденные потомки.";
      case "rpc_error": return "Ошибка соединения.";
      default: return "Не удалось выполнить действие.";
    }
  }
}