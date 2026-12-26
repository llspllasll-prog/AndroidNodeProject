// @ts-check

/**
 * Связь между двумя нодами.
 *
 * Типы (kind):
 * - "tree"         — обычная связь родитель → ребёнок
 * - "ring"         — связь по кольцу (соседние small-ноды)
 * - "exit_to_big"  — связь от exit-ноды к big-ноде кольца
 *
 * Link — это вычисляемая сущность: он не хранится в БД,
 * а строится Tree.buildLinks() на основе nodes и rings.
 */
export class Link {
    /**
     * @param {Object} data
     * @param {string} data.id
     * @param {string} data.from
     * @param {string} data.to
     * @param {"tree" | "ring" | "exit_to_big"} data.kind
     * @param {string | null} [data.ringId]
     * @param {boolean} [data.isClosing]
     */
    constructor(data) {
        /** @type {string} */
        this.id = data.id;

        /** @type {string} */
        this.from = data.from;

        /** @type {string} */
        this.to = data.to;

        /** @type {"tree" | "ring" | "exit_to_big"} */
        this.kind = data.kind;

        /** @type {string | null} */
        this.ringId = data.ringId || null;

        /**
         * Для ring-связей: является ли связь замыкающей (последняя → первая).
         * Замыкающая связь рисуется пунктиром, пока не все small пройдены.
         * @type {boolean}
         */
        this.isClosing = !!data.isClosing;
    }
}