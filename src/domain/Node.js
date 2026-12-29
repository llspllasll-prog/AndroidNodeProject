// @ts-check

import { NodeSize } from "./enums.js";

/**
 * @typedef {Object} Attachment
 * @property {string} path — путь к файлу или URL
 * @property {string} name — отображаемое имя
 * @property {"image" | "file" | "url"} type — тип вложения
 */

/**
 * Нода дерева навыков.
 *
 * Это «тупая» сущность: хранит данные и умеет себя валидировать,
 * но не знает ни про DOM, ни про БД, ни про другие ноды.
 * Вся логика связей (canTake, descendants) — в Tree.
 */
export class Node {
    /**
     * @param {Object} data
     * @param {string} data.id
     * @param {string} [data.title]
     * @param {string} [data.sub]
     * @param {string} [data.task]
     * @param {string} [data.skill]
     * @param {string} [data.size]
     * @param {string} [data.color]
     * @param {boolean} [data.terminal]
     * @param {string[]} [data.parents]
     * @param {"all" | "any"} [data.parentsMode]
     * @param {"all" | "any"} [data.parents_mode] - из Supabase (snake_case)
     * @param {[number, number]} [data.pos]
     * @param {Attachment | null} [data.attachment]
     */
    constructor(data) {
        /** @type {string} */
        this.id = data.id;

        /** @type {string} */
        this.title = data.title || data.id;

        /** @type {string} */
        this.sub = data.sub || "";

        /** @type {string} */
        this.task = data.task || "";

        /** @type {string} */
        this.skill = data.skill || "";

        /** @type {string} */
        this.size = data.size || NodeSize.SMALL;

        /** @type {string} */
        this.color = data.color || "#ffd700";

        /** @type {boolean} */
        this.terminal = !!data.terminal;

        /**
         * ID родительских нод. Пустой массив — корень.
         * @type {string[]}
         */
        this.parents = Array.isArray(data.parents) ? data.parents.slice() : [];

        /**
 * Режим проверки родителей:
 * - "all" (по умолчанию) — все parents должны быть mastered (AND)
 * - "any" — достаточно любого mastered (OR)
 * @type {"all" | "any"}
 */
        this.parentsMode = (data.parents_mode === "any" || data.parentsMode === "any") ? "any" : "all";

        /**
         * Позиция на SVG-канве.
         * @type {[number, number]}
         */
        this.pos = Node._normalizePos(data.pos);

        /**
         * Вложение (файл, картинка, ссылка).
         * @type {Attachment | null}
         */
        this.attachment = data.attachment || null;
    }

    /**
     * Проверяет, что позиция — валидная пара чисел.
     * Если нет — возвращает дефолт [1200, 1200].
     *
     * @param {unknown} pos
     * @returns {[number, number]}
     * @private
     */
    static _normalizePos(pos) {
        if (
            Array.isArray(pos) &&
            pos.length === 2 &&
            typeof pos[0] === "number" &&
            typeof pos[1] === "number" &&
            isFinite(pos[0]) &&
            isFinite(pos[1])
        ) {
            return [pos[0], pos[1]];
        }
        return [1200, 1200];
    }

    /**
     * Радиус ноды в зависимости от размера.
     * Используется и в Domain (для геометрии), и в View (для отрисовки).
     *
     * @returns {number}
     */
    radius() {
        switch (this.size) {
            case NodeSize.BOSS: return 44;
            case NodeSize.FORK: return 34;
            case NodeSize.SKILL: return 18;
            default: return 14;
        }
    }

    /**
     * Является ли нода «большой» (boss или fork).
     * Такие ноды рисуются иначе и имеют другой opacity при locked.
     *
     * @returns {boolean}
     */
    isBig() {
        return this.size === NodeSize.BOSS || this.size === NodeSize.FORK;
    }

    /**
     * Сериализация в plain-объект для сохранения в БД / localStorage.
     * Возвращает ровно те поля, которые хранятся в Supabase.
     *
     * @returns {Object}
     */
    toJSON() {
        return {
            id: this.id,
            title: this.title,
            sub: this.sub,
            task: this.task,
            skill: this.skill,
            size: this.size,
            color: this.color,
            terminal: this.terminal,
            parents: this.parents.slice(),
            parents_mode: this.parentsMode,
            pos: [this.pos[0], this.pos[1]],
            attachment: this.attachment,
        };
    }
}