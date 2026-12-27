// @ts-check

import { describe, it, expect, vi } from "vitest";
import { TreeController } from "../../src/controllers/TreeController.js";
import { TreeStore } from "../../src/store/TreeStore.js";
import { Tree } from "../../src/domain/Tree.js";
import { Node } from "../../src/domain/Node.js";

/**
 * @returns {any}
 */
function mockProgressService(ok = true, reason = "") {
  return {
    toggle: vi.fn(async () => (ok ? { ok: true } : { ok: false, reason })),
  };
}

/**
 * @returns {any}
 */
function mockTreeService() {
  return {
    savePositions: vi.fn(async () => {}),
    load: vi.fn(async () => {}),
  };
}

/**
 * @returns {any}
 */
function mockAuthService(isAdmin = false) {
  return {
    isAdmin: () => isAdmin,
    currentRole: () => (isAdmin ? "admin" : "guest"),
  };
}

/**
 * @returns {any}
 */
function mockTreeView() {
  return {
    render: vi.fn(),
    updateNode: vi.fn(),
    updateLinksFor: vi.fn(),
    showMessage: vi.fn(),
    openEditModal: vi.fn(),
    pan: vi.fn(),
    zoom: vi.fn(),
    onNodeClick: null,
    onNodeDblClick: null,
    onNodeHover: null,
    onNodeLeave: null,
    onNodeDrag: null,
    onNodeDragEnd: null,
    onSelectionChange: null,
    onCanvasPan: null,
    onCanvasZoom: null,
    onKey: null,
  };
}

/**
 * @returns {any}
 */
function mockTooltipView() {
  return {
    show: vi.fn(),
    scheduleHide: vi.fn(),
    cancelHide: vi.fn(),
    hide: vi.fn(),
  };
}

describe("TreeController", () => {
  it("onNodeClick вызывает progressService.toggle и notify", async () => {
    const store = new TreeStore();
    const tree = new Tree();
    tree.addNode(new Node({ id: "ROOT" }));
    tree.addNode(new Node({ id: "A", parents: ["ROOT"] }));
    store.setTree(tree);

    const progress = mockProgressService(true);
    const view = mockTreeView();

    const ctrl = new TreeController({
      progressService: progress,
      treeService: mockTreeService(),
      authService: mockAuthService(false),
      treeStore: store,
      treeView: view,
      tooltipView: mockTooltipView(),
    });

    await ctrl.onNodeClick("A");
    expect(progress.toggle).toHaveBeenCalledWith(tree, "A");
  });

  it("onNodeClick показывает сообщение при отказе", async () => {
    const store = new TreeStore();
    store.setTree(new Tree());
    const progress = mockProgressService(false, "locked");
    const view = mockTreeView();

    const ctrl = new TreeController({
      progressService: progress,
      treeService: mockTreeService(),
      authService: mockAuthService(false),
      treeStore: store,
      treeView: view,
      tooltipView: mockTooltipView(),
    });

    await ctrl.onNodeClick("A");
    expect(view.showMessage).toHaveBeenCalled();
  });

  it("onNodeDrag не двигает ноду, если не админ", () => {
    const store = new TreeStore();
    const tree = new Tree();
    tree.addNode(new Node({ id: "A", pos: [100, 100] }));
    store.setTree(tree);

    const view = mockTreeView();
    const ctrl = new TreeController({
      progressService: mockProgressService(),
      treeService: mockTreeService(),
      authService: mockAuthService(false),
      treeStore: store,
      treeView: view,
      tooltipView: mockTooltipView(),
    });

    ctrl.onNodeDrag("A", 10, 10);
    expect(tree.getNode("A")?.pos).toEqual([100, 100]);
  });

  it("onNodeDrag двигает ноду, если админ", () => {
    const store = new TreeStore();
    const tree = new Tree();
    tree.addNode(new Node({ id: "A", pos: [100, 100] }));
    store.setTree(tree);

    const view = mockTreeView();
    const ctrl = new TreeController({
      progressService: mockProgressService(),
      treeService: mockTreeService(),
      authService: mockAuthService(true),
      treeStore: store,
      treeView: view,
      tooltipView: mockTooltipView(),
    });

    ctrl.onNodeDrag("A", 10, 20);
    expect(tree.getNode("A")?.pos).toEqual([110, 120]);
    // В новой версии TreeController передаёт (tree, id) в updateNode
    expect(view.updateNode).toHaveBeenCalledWith(tree, "A");
  });
});