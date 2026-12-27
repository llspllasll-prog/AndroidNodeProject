// @ts-check

import { describe, it, expect, beforeEach } from "vitest";
import { LocalNodeRepository } from "../../src/repositories/local/LocalNodeRepository.js";
import { Node } from "../../src/domain/Node.js";

import { Window } from "happy-dom";
const window = new Window();
global.localStorage = window.localStorage;

describe("LocalNodeRepository", () => {
  /** @type {LocalNodeRepository} */
  let repo;

  beforeEach(() => {
    // Очищаем localStorage перед каждым тестом, чтобы тесты не влияли друг на друга
    localStorage.clear();
    repo = new LocalNodeRepository();
  });

  it("loadAll возвращает пустой массив, если ничего не сохранено", async () => {
    const nodes = await repo.loadAll();
    expect(nodes).toEqual([]);
  });

  it("saveAll + loadAll: сохраняет и загружает Node-экземпляры", async () => {
    const node = new Node({ id: "A", title: "Alpha", parents: ["ROOT"] });
    await repo.saveAll([node]);

    const loaded = await repo.loadAll();
    expect(loaded.length).toBe(1);
    // Важно: загруженный объект должен быть экземпляром Node, а не plain-объектом
    expect(loaded[0]).toBeInstanceOf(Node);
    expect(loaded[0].id).toBe("A");
    expect(loaded[0].title).toBe("Alpha");
    expect(loaded[0].parents).toEqual(["ROOT"]);
  });

  it("delete удаляет ноду по id", async () => {
    await repo.saveAll([
      new Node({ id: "A" }),
      new Node({ id: "B" }),
    ]);
    await repo.delete("A");
    const loaded = await repo.loadAll();
    expect(loaded.length).toBe(1);
    expect(loaded[0].id).toBe("B");
  });
});