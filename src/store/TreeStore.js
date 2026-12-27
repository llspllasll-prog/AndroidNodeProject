// @ts-check

import { Tree } from "../domain/Tree.js";

/**
 * Store для дерева.
 *
 * Хранит:
 * - текущий Tree (ноды, кольца, связи, статусы)
 * - множество выделенных id (selected)
 *
 * Уведомляет подписчиков при любом изменении.
 * View подписывается и перерисовывается.
 *
 * Это замена глобальным переменным NODES/status/selected и ручному refresh().
 */
export class TreeStore {
  constructor() {
    /** @type {Tree} */
    this.tree = new Tree();

    /** @type {Set<string>} */
    this.selected = new Set();

    /** @type {Set<() => void>} */
    this.listeners = new Set();
  }

  /**
   * Подписка на изменения.
   * @param {() => void} cb
   * @returns {() => void} — функция отписки
   */
  subscribe(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /**
   * Уведомить всех подписчиков.
   * @private
   */
  _emit() {
    this.listeners.forEach(cb => cb());
  }

  /**
   * Установить новое дерево (например, после загрузки).
   * Сбрасывает выделение.
   * @param {Tree} tree
   */
  setTree(tree) {
    this.tree = tree;
    this.selected.clear();
    this._emit();
  }

  /**
   * @returns {Tree}
   */
  getTree() {
    return this.tree;
  }

  /**
   * Установить выделение.
   * @param {Set<string>} ids
   */
  setSelected(ids) {
    this.selected = new Set(ids);
    this._emit();
  }

  /**
   * @returns {Set<string>}
   */
  getSelected() {
    return this.selected;
  }

  /**
   * Добавить/убрать id из выделения.
   * @param {string} id
   */
  toggleSelected(id) {
    if (this.selected.has(id)) this.selected.delete(id);
    else this.selected.add(id);
    this._emit();
  }

  /**
   * Очистить выделение.
   */
  clearSelected() {
    if (this.selected.size === 0) return;
    this.selected.clear();
    this._emit();
  }

  /**
   * Уведомить подписчиков без изменения данных.
   * Нужно, когда сервис изменил Tree напрямую (например, setStatus)
   * и надо перерисовать View.
   */
  notify() {
    this._emit();
  }
}