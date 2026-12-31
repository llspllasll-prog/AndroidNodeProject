// @ts-check

import { describe, it, expect } from "vitest";
import { Node } from "../../src/domain/Node.js";
import { NodeSize } from "../../src/domain/enums.js";

describe("Node", () => {
  it("parentsMode по умолчанию — all", () => {
    const n = new Node({ id: "A" });
    expect(n.parentsMode).toBe("all");
  });

  it("parentsMode читается из parents_mode (snake_case)", () => {
    const n = new Node({ id: "A", parents_mode: "any" });
    expect(n.parentsMode).toBe("any");
  });

  it("parentsMode читается из parentsMode (camelCase)", () => {
    const n = new Node({ id: "A", parentsMode: "any" });
    expect(n.parentsMode).toBe("any");
  });

  it("toJSON отдаёт parents_mode (snake_case), а не parentsMode", () => {
    const n = new Node({ id: "A", parentsMode: "any" });
    const j = /** @type {any} */ (n.toJSON());
    expect(j.parents_mode).toBe("any");
    expect(j.parentsMode).toBeUndefined();
  });

  it("radius зависит от size", () => {
    expect(new Node({ id: "A", size: NodeSize.SMALL }).radius()).toBe(14);
    expect(new Node({ id: "A", size: NodeSize.SKILL }).radius()).toBe(18);
    expect(new Node({ id: "A", size: NodeSize.FORK }).radius()).toBe(34);
    expect(new Node({ id: "A", size: NodeSize.BOSS }).radius()).toBe(44);
  });

  it("isBig — true для boss/fork", () => {
    expect(new Node({ id: "A", size: NodeSize.BOSS }).isBig()).toBe(true);
    expect(new Node({ id: "A", size: NodeSize.FORK }).isBig()).toBe(true);
    expect(new Node({ id: "A", size: NodeSize.SMALL }).isBig()).toBe(false);
    expect(new Node({ id: "A", size: NodeSize.SKILL }).isBig()).toBe(false);
  });

  it("_normalizePos: плохая позиция → [1200, 1200]", () => {
    const n = new Node({ id: "A", pos: /** @type {any} */ ("bad") });
    expect(n.pos).toEqual([1200, 1200]);
  });
});