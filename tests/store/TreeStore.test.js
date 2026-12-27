// @ts-check

import { describe, it, expect, vi } from "vitest";
import { TreeStore } from "../../src/store/TreeStore.js";
import { Tree } from "../../src/domain/Tree.js";

describe("TreeStore", () => {
  it("setTree уведомляет подписчиков", () => {
    const store = new TreeStore();
    const cb = vi.fn();
    store.subscribe(cb);

    const tree = new Tree();
    store.setTree(tree);

    expect(cb).toHaveBeenCalledTimes(1);
    expect(store.getTree()).toBe(tree);
  });

  it("setSelected уведомляет и сохраняет выделение", () => {
    const store = new TreeStore();
    const cb = vi.fn();
    store.subscribe(cb);

    store.setSelected(new Set(["A", "B"]));

    expect(cb).toHaveBeenCalledTimes(1);
    expect(store.getSelected().has("A")).toBe(true);
    expect(store.getSelected().has("B")).toBe(true);
  });

  it("toggleSelected добавляет и убирает id", () => {
    const store = new TreeStore();
    const cb = vi.fn();
    store.subscribe(cb);

    store.toggleSelected("A");
    expect(store.getSelected().has("A")).toBe(true);

    store.toggleSelected("A");
    expect(store.getSelected().has("A")).toBe(false);

    expect(cb).toHaveBeenCalledTimes(2);
  });

  it("clearSelected очищает и уведомляет", () => {
    const store = new TreeStore();
    store.setSelected(new Set(["A", "B"]));
    const cb = vi.fn();
    store.subscribe(cb);

    store.clearSelected();

    expect(store.getSelected().size).toBe(0);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("clearSelected не уведомляет, если уже пусто", () => {
    const store = new TreeStore();
    const cb = vi.fn();
    store.subscribe(cb);

    store.clearSelected();

    expect(cb).not.toHaveBeenCalled();
  });

  it("отписка работает", () => {
    const store = new TreeStore();
    const cb = vi.fn();
    const unsub = store.subscribe(cb);

    store.setTree(new Tree());
    expect(cb).toHaveBeenCalledTimes(1);

    unsub();
    store.setTree(new Tree());
    expect(cb).toHaveBeenCalledTimes(1); // не увеличилось
  });
});