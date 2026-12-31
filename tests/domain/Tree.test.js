// @ts-check

import { describe, it, expect, beforeEach } from "vitest";
import { Tree } from "../../src/domain/Tree.js";
import { Node } from "../../src/domain/Node.js";
import { Ring } from "../../src/domain/Ring.js";
import { NodeStatus, NodeSize } from "../../src/domain/enums.js";

/**
 * Хелпер: создаёт дерево с ROOT и одной нодой A (ребёнок ROOT).
 * Возвращает { tree }.
 */
function makeBasicTree() {
    const tree = new Tree();
    tree.addNode(new Node({ id: "ROOT", title: "Root", size: NodeSize.BOSS }));
    tree.addNode(new Node({ id: "A", title: "A", parents: ["ROOT"] }));
    return tree;
}

describe("Tree — базовая логика", () => {
    /** @type {Tree} */
    let tree;

    beforeEach(() => {
        tree = makeBasicTree();
    });

    it("ROOT всегда mastered после addNode", () => {
        expect(tree.getStatus("ROOT")).toBe(NodeStatus.MASTERED);
    });

    it("новая нода получает статус locked", () => {
        expect(tree.getStatus("A")).toBe(NodeStatus.LOCKED);
    });

    it("canTake(A) === true, если ROOT mastered", () => {
        expect(tree.canTake("A")).toBe(true);
    });

    it("canTake(B) === false, если родитель A не mastered", () => {
        tree.addNode(new Node({ id: "B", parents: ["A"] }));
        expect(tree.canTake("B")).toBe(false);
    });

    it("canTake(B) === true после того, как A mastered", () => {
        tree.addNode(new Node({ id: "B", parents: ["A"] }));
        tree.setStatus("A", NodeStatus.MASTERED);
        expect(tree.canTake("B")).toBe(true);
    });

    it("canUnlearn(A) === false, если есть mastered-потомок", () => {
        tree.addNode(new Node({ id: "B", parents: ["A"] }));
        tree.setStatus("A", NodeStatus.MASTERED);
        tree.setStatus("B", NodeStatus.MASTERED);
        expect(tree.canUnlearn("A")).toBe(false);
    });

    it("canUnlearn(A) === true, если потомков нет", () => {
        tree.setStatus("A", NodeStatus.MASTERED);
        expect(tree.canUnlearn("A")).toBe(true);
    });

    it("descendantsOf(ROOT) возвращает всех потомков", () => {
        tree.addNode(new Node({ id: "B", parents: ["A"] }));
        tree.addNode(new Node({ id: "C", parents: ["B"] }));
        const desc = tree.descendantsOf("ROOT");
        expect(desc).toContain("A");
        expect(desc).toContain("B");
        expect(desc).toContain("C");
        expect(desc).not.toContain("ROOT");
    });

    it("enforceConsistency сбрасывает mastered, если родитель не mastered", () => {
        tree.addNode(new Node({ id: "B", parents: ["A"] }));
        // Насильно ставим B = mastered, хотя A = locked
        tree.setStatus("B", NodeStatus.MASTERED);
        tree.enforceConsistency();
        expect(tree.getStatus("B")).toBe(NodeStatus.LOCKED);
    });

    it("recalcAvailable помечает A как available", () => {
        tree.recalcAvailable();
        expect(tree.getStatus("A")).toBe(NodeStatus.AVAILABLE);
    });
});

describe("Tree — кольца и hubAvailable", () => {
    it("hubAvailable(big) === true, когда все small mastered", () => {
        const tree = new Tree();
        tree.addNode(new Node({ id: "ROOT", size: NodeSize.BOSS }));
        tree.addNode(new Node({ id: "S1", parents: ["ROOT"] }));
        tree.addNode(new Node({ id: "S2", parents: ["ROOT"] }));
        tree.addNode(new Node({ id: "BIG", size: NodeSize.BOSS, parents: ["S1", "S2"] }));

        const ring = new Ring({
            id: "R_1",
            center: [0, 0],
            radius: 100,
            small: ["S1", "S2"],
            big: "BIG",
            exit: "S1",
            bigParents: ["S1", "S2"],
            shape: "circle",
        });
        tree.addRing(ring);

        // Пока small не mastered — хаб недоступен
        expect(tree.hubAvailable("BIG")).toBe(false);

        // Помечаем оба small
        tree.setStatus("S1", NodeStatus.MASTERED);
        tree.setStatus("S2", NodeStatus.MASTERED);

        // Теперь доступен
        expect(tree.hubAvailable("BIG")).toBe(true);
    });

    it("canTake(BIG) использует hubAvailable, а не parents", () => {
        const tree = new Tree();
        tree.addNode(new Node({ id: "ROOT", size: NodeSize.BOSS }));
        tree.addNode(new Node({ id: "S1", parents: ["ROOT"] }));
        tree.addNode(new Node({ id: "BIG", size: NodeSize.BOSS, parents: ["S1"] }));

        tree.addRing(new Ring({
            id: "R_1",
            center: [0, 0],
            radius: 100,
            small: ["S1"],
            big: "BIG",
            exit: "S1",
            bigParents: ["S1"],
            shape: "circle",
        }));

        expect(tree.canTake("BIG")).toBe(false); // S1 не mastered
        tree.setStatus("S1", NodeStatus.MASTERED);
        expect(tree.canTake("BIG")).toBe(true);
    });
});

describe("Tree — buildLinks", () => {
    it("строит tree-связи для обычных нод", () => {
        const tree = makeBasicTree();
        tree.buildLinks();
        expect(tree.links.some(l => l.from === "ROOT" && l.to === "A" && l.kind === "tree")).toBe(true);
    });

    it("не строит tree-связь между нодами одного кольца", () => {
        const tree = new Tree();
        tree.addNode(new Node({ id: "ROOT" }));
        tree.addNode(new Node({ id: "S1", parents: ["ROOT"] }));
        tree.addNode(new Node({ id: "S2", parents: ["S1"] })); // S2 зависит от S1
        tree.addRing(new Ring({
            id: "R_1",
            small: ["S1", "S2"],
            big: null,
            exit: "S1",
            bigParents: [],
            shape: "circle",
        }));
        tree.buildLinks();
        // S1 → S2 не должно быть tree-связью (они в одном кольце)
        expect(tree.links.some(l => l.from === "S1" && l.to === "S2" && l.kind === "tree")).toBe(false);
        // Зато есть ring-связь
        expect(tree.links.some(l => l.from === "S1" && l.to === "S2" && l.kind === "ring")).toBe(true);
    });
});
describe("Tree — canTake с parentsMode", () => {
  it("parentsMode: 'all' (по умолчанию) — все parents mastered", () => {
    const tree = new Tree();
    tree.addNode(new Node({ id: "A", parents: ["B", "C"], parentsMode: "all" }));
    tree.addNode(new Node({ id: "B" }));
    tree.addNode(new Node({ id: "C" }));
    expect(tree.canTake("A")).toBe(false);
    tree.setStatus("B", NodeStatus.MASTERED);
    expect(tree.canTake("A")).toBe(false);
    tree.setStatus("C", NodeStatus.MASTERED);
    expect(tree.canTake("A")).toBe(true);
  });

  it("parentsMode: 'any' — достаточно любого mastered", () => {
    const tree = new Tree();
    tree.addNode(new Node({ id: "A", parents: ["B", "C"], parentsMode: "any" }));
    tree.addNode(new Node({ id: "B" }));
    tree.addNode(new Node({ id: "C" }));
    expect(tree.canTake("A")).toBe(false);
    tree.setStatus("B", NodeStatus.MASTERED);
    expect(tree.canTake("A")).toBe(true);
  });

  it("canTake для хаба — hubAvailable (все small mastered)", () => {
    const tree = new Tree();
    tree.addNode(new Node({ id: "ROOT", size: NodeSize.BOSS }));
    tree.addNode(new Node({ id: "S1", parents: ["ROOT"] }));
    tree.addNode(new Node({ id: "S2", parents: ["ROOT"] }));
    tree.addNode(new Node({ id: "BIG", size: NodeSize.BOSS, parents: ["S1", "S2"] }));
    tree.addRing(new Ring({ id: "R_1", small: ["S1", "S2"], big: "BIG", exit: "S1", bigParents: ["S1", "S2"], shape: "circle" }));
    expect(tree.canTake("BIG")).toBe(false);
    tree.setStatus("S1", NodeStatus.MASTERED);
    expect(tree.canTake("BIG")).toBe(false);
    tree.setStatus("S2", NodeStatus.MASTERED);
    expect(tree.canTake("BIG")).toBe(true);
  });
});

describe("Tree — buildLinks ring/exit_to_big", () => {
  it("строит ring-связи и exit_to_big для кольца с big", () => {
    const tree = new Tree();
    tree.addNode(new Node({ id: "ROOT", size: NodeSize.BOSS }));
    tree.addNode(new Node({ id: "S1", parents: ["ROOT"] }));
    tree.addNode(new Node({ id: "S2", parents: ["ROOT"] }));
    tree.addNode(new Node({ id: "BIG", size: NodeSize.BOSS, parents: ["S1", "S2"] }));
    tree.addRing(new Ring({ id: "R_1", small: ["S1", "S2"], big: "BIG", exit: "S1", bigParents: ["S1", "S2"], shape: "circle" }));
    tree.buildLinks();
    expect(tree.links.some(l => l.kind === "ring" && l.ringId === "R_1")).toBe(true);
    expect(tree.links.some(l => l.kind === "exit_to_big" && l.ringId === "R_1")).toBe(true);
  });

  it("не строит exit_to_big, если big нет", () => {
    const tree = new Tree();
    tree.addNode(new Node({ id: "ROOT" }));
    tree.addNode(new Node({ id: "S1", parents: ["ROOT"] }));
    tree.addNode(new Node({ id: "S2", parents: ["ROOT"] }));
    tree.addRing(new Ring({ id: "R_1", small: ["S1", "S2"], big: null, exit: null, bigParents: [], shape: "custom" }));
    tree.buildLinks();
    expect(tree.links.some(l => l.kind === "exit_to_big")).toBe(false);
    expect(tree.links.some(l => l.kind === "ring" && l.ringId === "R_1")).toBe(true);
  });
});