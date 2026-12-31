// @ts-check

import { describe, it, expect, vi } from "vitest";
import { ProgressService } from "../../src/services/ProgressService.js";
import { Tree } from "../../src/domain/Tree.js";
import { Node } from "../../src/domain/Node.js";
import { NodeStatus, Role } from "../../src/domain/enums.js";

/**
 * Мок AuthService — возвращает заданную роль.
 * @param {string} role
 * @returns {any}
 */
function mockAuth(role) {
  return {
    currentRole: () => role,
    user: { id: "u1", email: "test@test.com", isAnonymous: role === Role.GUEST },
  };
}

/**
 * Мок TreeService — запоминает вызовы saveProgress.
 * @returns {any}
 */
function mockTreeService() {
  return {
    saveProgress: vi.fn(async () => {}),
    load: vi.fn(async () => {}),
  };
}

/**
 * Мок BalanceService.
 * @param {number} points
 * @returns {any}
 */
function mockBalance(points) {
  return {
    points,
    openNode: vi.fn(async () => {}),
    reload: vi.fn(async () => {}),
  };
}

function makeTree() {
  const tree = new Tree();
  tree.addNode(new Node({ id: "ROOT", size: "boss" }));
  tree.addNode(new Node({ id: "A", parents: ["ROOT"] }));
  tree.recalcAvailable();
  return tree;
}

/**
 * @returns {any}
 */
function mockAuthStore() {
  return {
    setPoints: vi.fn(),
  };
}

describe("ProgressService — студент", () => {
  it("клик по available с балансом 1 → открывает", async () => {
    const tree = makeTree();

    const auth = mockAuth(Role.STUDENT);
    const treeService = mockTreeService();
    const balance = mockBalance(1);

    const svc = new ProgressService({
      authService: auth,
      treeService,
      balanceService: balance,
      authStore: mockAuthStore(),
    });

    const res = await svc.toggle(tree, "A");
    expect(res.ok).toBe(true);
    expect(balance.openNode).toHaveBeenCalledWith("A");
    expect(balance.reload).toHaveBeenCalled();
  });

  it("клик по available с балансом 0 → отказ", async () => {
    const tree = makeTree();
    const auth = mockAuth(Role.STUDENT);
    const treeService = mockTreeService();
    const balance = mockBalance(0);

    const svc = new ProgressService({
      authService: auth,
      treeService,
      balanceService: balance,
      authStore: mockAuthStore(),
    });

    const res = await svc.toggle(tree, "A");
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("no_points");
    expect(balance.openNode).not.toHaveBeenCalled();
  });

  it("клик по locked → отказ", async () => {
    const tree = makeTree();
    tree.setStatus("A", NodeStatus.LOCKED);
    const auth = mockAuth(Role.STUDENT);
    const treeService = mockTreeService();
    const balance = mockBalance(1);

    const svc = new ProgressService({
      authService: auth,
      treeService,
      balanceService: balance,
      authStore: mockAuthStore(),
    });

    const res = await svc.toggle(tree, "A");
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("locked");
  });
});

describe("ProgressService — гость", () => {
  it("клик по available → mastered локально", async () => {
    const tree = makeTree();
    const auth = mockAuth(Role.GUEST);
    const treeService = mockTreeService();
    const balance = mockBalance(0);

    const svc = new ProgressService({
      authService: auth,
      treeService,
      balanceService: balance,
      authStore: mockAuthStore(),
    });

    const res = await svc.toggle(tree, "A");
    expect(res.ok).toBe(true);
    expect(tree.getStatus("A")).toBe(NodeStatus.MASTERED);
    expect(treeService.saveProgress).toHaveBeenCalled();
  });
});

describe("ProgressService — busy", () => {
  it("повторный клик по той же ноде, пока идёт RPC — busy", async () => {
    const tree = makeTree();
    const auth = mockAuth(Role.STUDENT);
    const treeService = mockTreeService();
    const balance = mockBalance(1);

    // openNode — медленный (Promise, который не резолвится сразу)
    /** @type {(v?: any) => void} */
    let resolveOpen = () => {};
    balance.openNode = vi.fn(() => new Promise(res => { resolveOpen = res; }));

    const svc = new ProgressService({ authService: auth, treeService, balanceService: balance, authStore: mockAuthStore(),});

    const p1 = svc.toggle(tree, "A"); // первый клик — ждёт RPC
    const res2 = await svc.toggle(tree, "A"); // второй — busy
    expect(res2.ok).toBe(false);
    expect(res2.reason).toBe("busy");

    resolveOpen();
    const res1 = await p1;
    expect(res1.ok).toBe(true);
  });
});