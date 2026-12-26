// @ts-check

/**
 * Кольцо — группировка нод вокруг общей big-ноды (boss/fork).
 *
 * Семантика:
 * - `small` — ноды, которые идут по кольцу (цепочка)
 * - `big`   — центральная нода (boss/fork), к которой ведёт exit
 * - `exit`  — нода из small, от которой идёт связь к big
 * - `bigParents` — все small-ноды, которые являются «родителями» big
 * - `shape` — "circle" (правильный круг) или "custom" (свободная форма)
 *
 * Кольцо не хранит ссылки на Node — только id. Это позволяет
 * сериализовать его в JSON без циклов.
 */

/**
 * @typedef {Object} RingData
 * @property {string} id
 * @property {[number, number]} [center]
 * @property {number} [radius]
 * @property {string[]} [small]
 * @property {string | null} [big]
 * @property {string | null} [exit]
 * @property {string[]} [bigParents]
 * @property {string[]} [big_parents] - snake_case из БД
 * @property {boolean} [terminal]
 * @property {"circle" | "custom"} [shape]
 */

export class Ring {

    /**
    * @param {RingData} data
    */
    constructor(data) {
        /** @type {string} */
        this.id = data.id;

        /** @type {[number, number]} */
        this.center = Array.isArray(data.center) && data.center.length === 2
            ? [data.center[0], data.center[1]]
            : [0, 0];

        /** @type {number} */
        this.radius = typeof data.radius === "number" && data.radius > 0
            ? data.radius
            : 100;

        /** @type {string[]} */
        this.small = Array.isArray(data.small) ? data.small.slice() : [];

        /** @type {string | null} */
        this.big = data.big || null;

        /** @type {string | null} */
        this.exit = data.exit || null;

        /** @type {string[]} */
        this.bigParents = Array.isArray(data.bigParents)
            ? data.bigParents.slice()
            : (Array.isArray(data.big_parents) ? data.big_parents.slice() : []);

        /** @type {boolean} */
        this.terminal = !!data.terminal;

        /** @type {"circle" | "custom"} */
        this.shape = (data.shape === "circle" || data.shape === "custom")
            ? data.shape
            : "custom";
    }

    /**
     * Сериализация для Supabase. Обрати внимание: `bigParents` → `big_parents`
     * (snake_case в БД, camelCase в JS).
     *
     * @returns {Object}
     */
    toJSON() {
        return {
            id: this.id,
            center: [this.center[0], this.center[1]],
            radius: this.radius,
            small: this.small.slice(),
            big: this.big,
            exit: this.exit,
            big_parents: this.bigParents.slice(),
            terminal: this.terminal,
            shape: this.shape,
        };
    }
}