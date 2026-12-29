// @ts-check

import { Node } from "../domain/Node.js";
import { Ring } from "../domain/Ring.js";

/**
 * Контроллер админ-операций.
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
   * @param {Object} formData
   */
  async saveNode(formData) {
    if (!this.authService.isAdmin()) return;

    const tree = this.treeStore.getTree();
    const { mode, id, title, sub, task, skill, size, color, parents, parentsMode, attachment } = formData;

    if (!id) { this.modalView.showMessage("Укажи ID"); return; }

    for (const p of parents) {
      if (p === id) { this.modalView.showMessage("Узел не может быть родителем сам себе."); return; }
      if (!tree.getNode(p)) { this.modalView.showMessage("Родитель не найден: " + p); return; }
      const desc = tree.descendantsOf(id);
      if (desc.includes(p)) { this.modalView.showMessage("Цикл: " + p + " является потомком " + id); return; }
    }

    if (mode === "add") {
      if (tree.getNode(id)) { this.modalView.showMessage("ID уже существует"); return; }
      const parent = tree.getNode(parents[0]);
      /** @type {[number, number]} */
      let pos = [1200, 1200];
      if (parent) {
        pos = [parent.pos[0] + 160, parent.pos[1] + 60];
      } else {
        const root = tree.getNode("ROOT");
        if (root) pos = [root.pos[0] + 200, root.pos[1] + 100];
        else pos = [1400, 1300];
      }

      const node = new Node({
        id, title, sub, task, skill, size, color, parents, pos, attachment, parentsMode
      });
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
      node.parentsMode = parentsMode;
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

  /**
   * @param {string} id
   */
  async deleteNode(id) {
    if (!this.authService.isAdmin()) return;
    if (id === "ROOT") return;

    const tree = this.treeStore.getTree();
    if (tree.childrenOf(id).length > 0) {
      this.modalView.showMessage("Нельзя удалить: есть дочерние ноды.");
      return;
    }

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

    if (this.treeService.deleteNode) {
      await this.treeService.deleteNode(id);
    }

    await this.treeService.saveNodes(tree);
    await this.treeService.saveRings(tree);
    await this.treeService.saveProgress(tree);

    this.treeStore.notify();
  }

  // ============================================================
  // Кольца
  // ============================================================

  _nextRingId(prefix = "R_") {
    const tree = this.treeStore.getTree();
    let i = 1;
    while (tree.rings.some(r => r.id === prefix + i)) i++;
    return prefix + i;
  }

  createRingFromSelection() {
    if (!this.authService.isAdmin()) return;
    const tree = this.treeStore.getTree();
    const selected = [...this.treeStore.getSelected()].filter(id => tree.getNode(id));
    if (selected.length < 2) {
      alert("Выдели минимум 2 ноды, чтобы создать кольцо.");
      return;
    }

    tree.rings.forEach(r => {
      r.small = r.small.filter(s => !selected.includes(s));
      if (r.exit && selected.includes(r.exit)) r.exit = null;
      if (r.big && selected.includes(r.big)) r.big = null;
    });

    const big = selected.find(id => tree.getNode(id)?.size === "boss") || null;
    const smalls = big ? selected.filter(id => id !== big) : selected.slice();

    if (big) {
      const bigNode = tree.getNode(big);
      if (bigNode) {
        bigNode.parents = bigNode.parents || [];
        smalls.forEach(s => { if (!bigNode.parents.includes(s)) bigNode.parents.push(s); });
      }
    }

    const pts = (smalls.length ? smalls : selected)
      .map(id => tree.getNode(id))
      .filter(Boolean)
      .map(n => n.pos);
    if (!pts.length) return;
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const rad = pts.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cy), 0) / pts.length;

    const ring = new Ring({
      id: this._nextRingId(),
      center: [cx, cy],
      radius: rad || 100,
      small: smalls.slice(),
      big: big,
      exit: smalls[0] || null,
      bigParents: smalls.slice(),
      terminal: false,
      shape: "custom",
    });
    tree.addRing(ring);

    tree.buildLinks();
    tree.enforceConsistency();
    tree.recalcAvailable();

    this.treeStore.notify();
    this.treeService.saveRings(tree);
    this.treeService.saveNodes(tree);
    this.treeService.savePositions(tree);
  }

  async deleteRingFromSelection() {
    if (!this.authService.isAdmin()) return;
    const tree = this.treeStore.getTree();
    const ids = new Set([...this.treeStore.getSelected()]);
    const affected = tree.rings.filter(r => r.small.some(s => ids.has(s)) || (r.big && ids.has(r.big)));
    if (affected.length === 0) {
      alert("Среди выделенных нет нод, входящих в кольцо. Выдели любую ноду кольца и нажми ещё раз.");
      return;
    }

    // Запоминаем id удалённых колец — чтобы удалить их из БД
    const removedIds = affected.map(r => r.id);

    for (let i = tree.rings.length - 1; i >= 0; i--) {
      const r = tree.rings[i];
      if (affected.includes(r)) tree.rings.splice(i, 1);
    }

    tree.buildLinks();
    tree.enforceConsistency();
    tree.recalcAvailable();

    // Удаляем из БД (upsert не удаляет отсутствующие кольца)
    if (this.treeService.deleteRing) {
      for (const rid of removedIds) {
        await this.treeService.deleteRing(rid);
      }
    } else if (this.treeService.ringRepo && this.treeService.ringRepo.delete) {
      for (const rid of removedIds) {
        await this.treeService.ringRepo.delete(rid);
      }
    }

    this.treeStore.notify();
    this.treeService.saveRings(tree);
    this.treeService.savePositions(tree);
    this.treeService.saveNodes(tree);
  }

  assignBigFromSelection() {
    if (!this.authService.isAdmin()) return;
    const tree = this.treeStore.getTree();
    const ids = [...this.treeStore.getSelected()].filter(id => tree.getNode(id));
    if (ids.length < 2) {
      alert("Выдели big-ноду (boss) и хотя бы одну small-ноду кольца.");
      return;
    }
    const bigId = ids.find(id => tree.getNode(id)?.size === "boss");
    if (!bigId) {
      alert("Среди выделенных нет boss-ноды. Сделай нужную ноду типом boss в модалке.");
      return;
    }
    const smalls = ids.filter(id => id !== bigId);

    let ring = tree.rings.find(r => r.small.some(s => smalls.includes(s)));
    if (!ring) {
      ring = new Ring({
        id: this._nextRingId(),
        center: [0, 0],
        radius: 100,
        small: smalls.slice(),
        big: bigId,
        exit: smalls[0] || null,
        bigParents: smalls.slice(),
        terminal: false,
        shape: "custom",
      });
      tree.addRing(ring);
    } else {
      ring.big = bigId;
      ring.small = smalls.slice();
      ring.exit = smalls[0] || null;
      ring.bigParents = smalls.slice();
    }

    const bigNode = tree.getNode(bigId);
    if (bigNode) {
      bigNode.parents = bigNode.parents || [];
      smalls.forEach(s => { if (!bigNode.parents.includes(s)) bigNode.parents.push(s); });
    }

    const pts = smalls.map(id => tree.getNode(id)).filter(Boolean).map(n => n.pos);
    if (pts.length) {
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      const rad = pts.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cy), 0) / pts.length;
      ring.center = [cx, cy];
      ring.radius = rad || ring.radius;
    }

    tree.buildLinks();
    tree.enforceConsistency();
    tree.recalcAvailable();

    this.treeStore.notify();
    this.treeService.saveRings(tree);
    this.treeService.savePositions(tree);
    this.treeService.saveNodes(tree);
  }

  /**
   * @param {"circle" | "custom"} shape
   */
  setRingShape(shape) {
    if (!this.authService.isAdmin()) return;
    const tree = this.treeStore.getTree();
    const ringIds = new Set();
    this.treeStore.getSelected().forEach(id => {
      tree.rings.forEach(r => {
        if (r.small.includes(id) || r.big === id) ringIds.add(r.id);
      });
    });
    if (ringIds.size === 0) {
      alert("Выдели ноду кольца (или несколько), чтобы задать форму.");
      return;
    }

    ringIds.forEach(rid => {
      const r = tree.getRing(rid);
      if (!r || !r.small || r.small.length === 0) return;
      r.shape = shape;

      if (shape === "circle") {
        const pts = r.small.map(id => tree.getNode(id)).filter(Boolean).map(n => n.pos);
        if (pts.length < 2) return;
        const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
        const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;

        let rad = pts.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cy), 0) / pts.length;
        if (!rad || rad < 20) rad = 140;

        const angles = r.small.map(id => {
          const n = tree.getNode(id);
          if (!n) return 0;
          return Math.atan2(n.pos[1] - cy, n.pos[0] - cx);
        });
        const order = r.small.map((id, i) => ({ id, a: angles[i] }))
          .map(o => ({ ...o, a: o.a < 0 ? o.a + Math.PI * 2 : o.a }))
          .sort((x, y) => x.a - y.a);

        r.small = order.map(o => o.id);

        const n = r.small.length;
        const start = order[0].a;
        r.small.forEach((id, i) => {
          const node = tree.getNode(id);
          if (!node) return;
          const a = start + (2 * Math.PI) * (i / n);
          node.pos = [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
        });

        if (r.big && tree.getNode(r.big)) {
          tree.getNode(r.big).pos = [cx, cy];
        }

        r.center = [cx, cy];
        r.radius = rad;
      }
    });

    tree.buildLinks();
    this.treeStore.notify();
    this.treeService.saveRings(tree);
    this.treeService.savePositions(tree);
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
    try {
      await this.balanceService.adminAddPoints(email, delta);
    } catch (e) {
      alert("Ошибка: " + (e instanceof Error ? e.message : "неизвестно"));
    }
  }

  async resetUserProgress(email) {
    if (!this.authService.isAdmin()) return;
    try {
      await this.balanceService.resetProgress(email);
    } catch (e) {
      alert("Ошибка: " + (e instanceof Error ? e.message : "неизвестно"));
    }
  }
}