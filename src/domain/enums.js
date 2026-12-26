// @ts-check

/**
 * Статус ноды в дереве прогресса.
 *
 * - LOCKED    — нода недоступна: не все предпосылки пройдены
 * - AVAILABLE — нода доступна: можно взять (кликнуть)
 * - MASTERED  — нода пройдена
 *
 * @readonly
 * @enum {string}
 */
export const NodeStatus = Object.freeze({
    LOCKED: "locked",
    AVAILABLE: "available",
    MASTERED: "mastered",
});

/**
 * Тип (размер) ноды. Влияет на радиус и форму отрисовки.
 *
 * - SMALL — обычный шаг (радиус 14)
 * - SKILL — навык, ромб (радиус 18)
 * - FORK  — развилка, шестиугольник (радиус 34)
 * - BOSS  — хаб / большая нода, звезда (радиус 44)
 *
 * @readonly
 * @enum {string}
 */
export const NodeSize = Object.freeze({
    SMALL: "small",
    SKILL: "skill",
    FORK: "fork",
    BOSS: "boss",
});

/**
 * Роль пользователя. Определяет, что ему можно делать.
 *
 * - GUEST   — анонимный вход, прогресс хранится только локально
 * - STUDENT — вход по email, тратит очки на открытие нод
 * - ADMIN   — полный доступ, редактирование, начисление очков
 *
 * @readonly
 * @enum {string}
 */
export const Role = Object.freeze({
    GUEST: "guest",
    STUDENT: "student",
    ADMIN: "admin",
});