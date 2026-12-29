// @ts-check

import { NodeStatus } from "../domain/enums.js";

/**
 * Контроллер дерева.
 */
export class TreeController {
  /**
   * @param {Object} deps
   * @param {any} deps.progressService
   * @param {any} deps.treeService
   * @param {any} deps.authService
   * @param {any} deps.treeStore
   * @param {any} deps.treeView
   * @param {any} deps.tooltipView
   * @param {any} deps.contextMenuView
   */
  constructor({ progressService, treeService, authService, treeStore, treeView, tooltipView, contextMenuView }) {
    this.progressService = progressService;
    this.treeService = treeService;
    this.authService = authService;
    this.treeStore = treeStore;
    this.treeView = treeView;
    this.tooltipView = tooltipView;
    this.contextMenuView = contextMenuView;

    /** @type {any} */
    this._renderedTree = null;

    /** @type {Set<string>} */
    this.activeNodeIds = new Set();
    /** @type {((id: string) => void) | null} */
    this.onAddNodeRequest = null;

    /** @type {((id: string) => void) | null} */
    this.onEditRequest = null;
    /** @type {((id: string) => void) | null} */
    this.onDeleteRequest = null;
    /** @type {(() => void) | null} */
    this.onRingCreate = null;

    this.treeStore.subscribe(() => {
      const tree = this.treeStore.getTree();
      const selected = this.treeStore.getSelected();

      if (tree !== this._renderedTree) {
        this._renderedTree = tree;
        this.treeView.render(tree, selected);
      } else {
        this.treeView.refreshColors(tree, selected);
        this.treeView.updateSelection(selected);
      }

      // Все доступные ноды — у них будет пульсировать аура
      const allAvail = tree.allNodes()
        .filter(n => tree.getStatus(n.id) === NodeStatus.AVAILABLE)
        .map(n => n.id);
      this.activeNodeIds = new Set(allAvail);
      this.treeView.setActiveNodes(this.activeNodeIds);
    });

    this._bindViewEvents();
  }

  _bindViewEvents() {
    this.treeView.onNodeClick = (id) => this.onNodeClick(id);
    this.treeView.onNodeDblClick = (id) => this.onNodeDblClick(id);
    this.treeView.onNodeHover = (id, evt) => this.onNodeHover(id, evt);
    this.treeView.onNodeLeave = () => this.onNodeLeave();
    this.treeView.onNodeDrag = (id, dx, dy) => this.onNodeDrag(id, dx, dy);
    this.treeView.onNodeDragEnd = () => this.onNodeDragEnd();
    this.treeView.onSelectionChange = (ids) => this.onSelectionChange(ids);
    this.treeView.onCanvasPan = (dx, dy) => this.onCanvasPan(dx, dy);
    this.treeView.onCanvasZoom = (factor, x, y) => this.onCanvasZoom(factor, x, y);
    this.treeView.onKey = (e) => this.onKey(e);
    this.treeView.onNodeContextMenu = (id, evt) => this.onNodeContextMenu(id, evt);
  }

  async onNodeClick(id) {
    if (id === "ROOT") return;
    const tree = this.treeStore.getTree();
    const node = tree.getNode(id);
    if (!node) return;

    // Показать боковую панель с информацией о ноде
    const status = tree.getStatus(id);
    const role = this.authService.currentRole();
    this.tooltipView.showSidebar(node, status, role);

    const res = await this.progressService.toggle(tree, id);
    if (!res.ok) {
      this.treeView.showMessage(this._messageForReason(res.reason));
      return;
    }

    const allAvail = tree.allNodes()
      .filter(n => tree.getStatus(n.id) === NodeStatus.AVAILABLE)
      .map(n => n.id);
    this.activeNodeIds = new Set(allAvail);
    this.treeView.setActiveNodes(this.activeNodeIds);

    this.treeStore.notify();
  }

  onNodeDblClick(id) {
    if (!this.authService.isAdmin()) return;
    if (this.onEditRequest) this.onEditRequest(id);
  }

  onNodeHover(id, evt) {
    const tree = this.treeStore.getTree();
    const node = tree.getNode(id);
    if (!node) return;
    const status = tree.getStatus(id);
    const role = this.authService.currentRole();
    this.tooltipView.show(node, status, role, evt);
  }

  onNodeLeave() {
    this.tooltipView.scheduleHide();
  }

  onNodeDrag(id, dx, dy) {
    if (!this.authService.isAdmin()) return;
    const tree = this.treeStore.getTree();

    const selected = this.treeStore.getSelected();
    const ids = (selected.size > 1 && selected.has(id)) ? [...selected] : [id];

    for (const nid of ids) {
      const node = tree.getNode(nid);
      if (!node) continue;
      node.pos = [node.pos[0] + dx, node.pos[1] + dy];
      this.treeView.updateNode(tree, nid);
      this.treeView.updateLinksFor(tree, nid);
    }
  }

  async onNodeDragEnd() {
    if (!this.authService.isAdmin()) return;
    const tree = this.treeStore.getTree();
    await this.treeService.savePositions(tree);
  }

  onSelectionChange(ids) {
    this.treeStore.setSelected(ids);
  }

  onCanvasPan(dx, dy) {
    // панорама уже применена внутри TreeView._onMouseMove → pan()
  }

  onCanvasZoom(factor, x, y) {
    // зум уже применён внутри TreeView.zoom
  }

  onKey(e) {
    if (!this.authService.isAdmin()) return;
  }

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

  onNodeContextMenu(id, evt) {
    if (!this.authService.isAdmin()) return;
    const tree = this.treeStore.getTree();
    const node = tree.getNode(id);
    if (!node) return;

    const children = tree.childrenOf(id);
    const isRoot = id === "ROOT";

    this.contextMenuView.show(evt.clientX, evt.clientY, [
      {
        label: "Добавить ноду",
        action: () => { if (this.onAddNodeRequest) this.onAddNodeRequest(id); },
      },
      {
        label: "Редактировать",
        action: () => { if (this.onEditRequest) this.onEditRequest(id); },
      },
      {
        label: "Удалить",
        danger: true,
        disabled: isRoot || children.length > 0,
        action: () => { this._deleteNode(id); },
      },
      {
        label: "Сделать big",
        action: () => { this._makeBig(id); },
      },
      {
        label: "Создать кольцо (с выделенными)",
        action: () => { if (this.onRingCreate) this.onRingCreate(); },
      },
    ]);
  }

  _deleteNode(id) {
    // Вызываем AdminController через колбэк (или напрямую)
    if (this.onDeleteRequest) this.onDeleteRequest(id);
  }

  _makeBig(id) {
    // Изменить size на "boss" и перерисовать
    const tree = this.treeStore.getTree();
    const node = tree.getNode(id);
    if (!node) return;
    node.size = "boss";
    this.treeView.updateNode(tree, id);
    this.treeStore.notify();
    // Сохранить
    this.treeService.saveNodes(tree);
  }
}