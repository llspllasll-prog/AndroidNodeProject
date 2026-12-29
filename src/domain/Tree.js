// @ts-check

import { Node } from "./Node.js";
import { Ring } from "./Ring.js";
import { Link } from "./Link.js";
import { NodeStatus } from "./enums.js";

/**
 * Агрегат домена: хранит всё дерево (ноды, кольца, связи, статусы)
 * и содержит ВСЮ логику правил.
 *
 * Это единственное место, где живут правила «можно ли взять ноду»,
 * «можно ли снять», «какие ноды доступны».
 * Никакого DOM, никакого Supabase, никакого localStorage — только чистые данные и правила.
 *
 * Это позволяет тестировать всю логику прогресса без браузера.
 */
export class Tree {
    constructor() {
        /**
         * Хранилище всех нод. Ключ — id ноды (строка), значение — экземпляр Node.
         * Map выбран вместо обычного объекта, потому что:
         * 1. Быстрее поиск по ключу (O(1)).
         * 2. Можно безопасно использовать id вроде "__proto__" или "constructor".
         * @type {Map<string, Node>}
         */
        this.nodes = new Map();

        /**
         * Список всех колец (группировок нод вокруг big-ноды).
         * Кольца хранятся массивом, потому что порядок колец важен для отрисовки,
         * а поиск по id делается редко (обычно перебором через find).
         * @type {Ring[]}
         */
        this.rings = [];

        /**
         * Список всех связей (вычисляется из nodes + rings методом buildLinks).
         * В БД не хранится — это производная сущность.
         * @type {Link[]}
         */
        this.links = [];

        /**
         * Хранилище статусов всех нод. Ключ — id ноды, значение — одно из
         * значений NodeStatus ("locked" | "available" | "mastered").
         * @type {Map<string, string>}
         */
        this.status = new Map();
    }

    // ============================================================
    // CRUD нод
    // ============================================================

    /**
     * Добавляет ноду в дерево.
     *
     * Если нода с таким id уже существует — она заменяется новой.
     * При добавлении новому узлу сразу назначается начальный статус:
     * - ROOT всегда "mastered" (это корень, он пройден по умолчанию)
     * - все остальные — "locked" (закрыты, пока не пройдены предпосылки)
     *
     * Если статус уже был установлен ранее (например, при загрузке из БД),
     * мы его не перезаписываем — это важно для восстановления прогресса.
     *
     * @param {Node} node — экземпляр ноды для добавления
     */
    addNode(node) {
        this.nodes.set(node.id, node);
        if (!this.status.has(node.id)) {
            this.status.set(
                node.id,
                node.id === "ROOT" ? NodeStatus.MASTERED : NodeStatus.LOCKED
            );
        }
    }

    /**
     * Удаляет ноду по её id.
     *
     * Защита: нельзя удалить ROOT (корень дерева).
     * Возвращает true, если нода существовала и была удалена, false — если нет.
     *
     * ВАЖНО: метод не трогает кольца и связи. Если нода была в кольце,
     * кольцо останется с битой ссылкой, пока кто-то (TreeService) не вызовет
     * очистку и buildLinks().
     *
     * @param {string} id — id ноды
     * @returns {boolean} — true, если нода была и удалена
     */
    removeNode(id) {
        if (id === "ROOT") return false;
        const existed = this.nodes.delete(id);
        this.status.delete(id);
        return existed;
    }

    /**
     * Возвращает ноду по id или undefined, если такой нет.
     * @param {string} id
     * @returns {Node | undefined}
     */
    getNode(id) {
        return this.nodes.get(id);
    }

    /**
     * Возвращает массив всех нод.
     * Нужно, когда нужен полный перебор (например, для отрисовки).
     * @returns {Node[]}
     */
    allNodes() {
        return [...this.nodes.values()];
    }

    // ============================================================
    // Статусы
    // ============================================================

    /**
     * Возвращает статус ноды.
     * Если статус не установлен (ноды нет или она новая) — возвращает "locked".
     * @param {string} id
     * @returns {string}
     */
    getStatus(id) {
        return this.status.get(id) || NodeStatus.LOCKED;
    }

    /**
     * Устанавливает статус ноды.
     * Если ноды с таким id нет — ничего не делает (защита от опечаток).
     * @param {string} id
     * @param {string} st — одно из значений NodeStatus
     */
    setStatus(id, st) {
        if (!this.nodes.has(id)) return;
        this.status.set(id, st);
    }

    /**
     * Возвращает массив id всех нод со статусом "mastered".
     *
     * Используется при сохранении прогресса: в БД пишутся только id пройденных нод.
     * Обратное действие — при загрузке: для каждого id из массива ставится статус "mastered".
     *
     * @returns {string[]}
     */
    masteredIds() {
        /** @type {string[]} */
        const out = [];
        for (const [id, st] of this.status.entries()) {
            if (st === NodeStatus.MASTERED) out.push(id);
        }
        return out;
    }

    // ============================================================
    // Логика правил
    // ============================================================

    /**
     * Возвращает ВСЕХ потомков ноды (не только прямых детей, а всю ветку вниз).
     *
     * Алгоритм: обход в глубину (DFS) с использованием стека.
     * Защита от циклов: множество visited — чтобы не зациклиться,
     * если в данных случайно оказался цикл (A → B → A).
     *
     * Пример:
     *   ROOT → A → B → C
     *   потомки(ROOT) = [A, B, C]
     *   потомки(A) = [B, C]
     *   потомки(B) = [C]
     *   потомки(C) = []
     *
     * @param {string} id — id ноды, для которой ищем потомков
     * @returns {string[]} — массив id всех потомков (без самой ноды)
     */
    descendantsOf(id) {
        /** @type {string[]} */
        const out = [];
        /** @type {Set<string>} */
        const visited = new Set([id]);
        /** @type {string[]} */
        const stack = [id];

        while (stack.length > 0) {
            const cur = stack.pop();
            if (cur === undefined) break; // защита от undefined (хотя while гарантирует)

            for (const n of this.nodes.values()) {
                if (visited.has(n.id)) continue;
                if ((n.parents || []).includes(cur)) {
                    out.push(n.id);
                    visited.add(n.id);
                    stack.push(n.id);
                }
            }
        }
        return out;
    }

    /**
     * Возвращает прямых детей ноды (тех, у кого она указана в parents).
     * @param {string} id
     * @returns {string[]}
     */
    childrenOf(id) {
        /** @type {string[]} */
        const out = [];
        for (const n of this.nodes.values()) {
            if ((n.parents || []).includes(id)) out.push(n.id);
        }
        return out;
    }

    /**
     * Проверяет, есть ли у ноды mastered-потомки.
     *
     * Нужно для canUnlearn: нельзя снять отметку "mastered" с ноды,
     * если кто-то из её потомков тоже mastered (иначе логика сломается —
     * потомок окажется пройден без пройденного родителя).
     *
     * @param {string} id
     * @returns {boolean}
     */
    hasMasteredDescendant(id) {
        return this.descendantsOf(id).some(
            d => this.getStatus(d) === NodeStatus.MASTERED
        );
    }

    /**
     * Проверяет, доступен ли хаб (boss/fork), у которого есть кольца.
     *
     * Логика:
     * 1. Если у хаба нет колец — он работает как обычная нода:
     *    доступен, когда все его parents mastered.
     * 2. Если у хаба есть кольца — он доступен, когда ВСЕ small-ноды
     *    ВСЕХ его колец mastered.
     *
     * @param {string} hubId
     * @returns {boolean}
     */
    hubAvailable(hubId) {
        const rings = this.rings.filter(r => r.big === hubId);

        if (rings.length === 0) {
            const n = this.getNode(hubId);
            if (!n) return false;
            return (n.parents || []).every(
                p => this.getStatus(p) === NodeStatus.MASTERED
            );
        }

        const all = new Set();
        rings.forEach(r => r.small.forEach(s => all.add(s)));
        return [...all].every(id => this.getStatus(id) === NodeStatus.MASTERED);
    }

    /**
     * Проверяет, можно ли взять (открыть) ноду.
     *
     * Правило:
     * - Если нода — хаб (есть кольца с big = id) → hubAvailable
     * - Иначе — все parents должны быть mastered
     *
     * @param {string} id
     * @returns {boolean}
     */
    canTake(id) {
        const n = this.getNode(id);
        if (!n) return false;

        const rings = this.rings.filter(r => r.big === id);
        if (rings.length > 0) return this.hubAvailable(id);

        const parents = n.parents || [];
        if (parents.length === 0) return true; // корень без родителей — доступен

        if (n.parentsMode === "any") {
            // достаточно любого mastered
            return parents.some(p => this.getStatus(p) === NodeStatus.MASTERED);
        }
        // по умолчанию — все
        return parents.every(p => this.getStatus(p) === NodeStatus.MASTERED);
    }

    /**
     * Проверяет, можно ли снять отметку "mastered" с ноды.
     * Нельзя, если есть mastered-потомки.
     * @param {string} id
     * @returns {boolean}
     */
    canUnlearn(id) {
        return !this.hasMasteredDescendant(id);
    }

    /**
     * Приводит статусы в согласованное состояние.
     *
     * Что делает: если нода mastered, но canTake(id) === false
     * (например, её родитель был снят или удалён), статус сбрасывается в locked.
     * Повторяет, пока есть изменения, но не более 50 итераций (защита от бесконечного цикла).
     *
     * Это устраняет рассинхрон, который мог возникнуть при загрузке из БД
     * или при удалении родителя.
     */
    enforceConsistency() {
        let changed = true;
        let guard = 0;
        while (changed && guard < 50) {
            changed = false;
            for (const n of this.nodes.values()) {
                if (n.id === "ROOT") continue;
                if (this.getStatus(n.id) !== NodeStatus.MASTERED) continue;
                if (!this.canTake(n.id)) {
                    this.setStatus(n.id, NodeStatus.LOCKED);
                    changed = true;
                }
            }
            guard++;
        }
    }

    /**
     * Пересчитывает статусы available/locked для всех нод,
     * кроме ROOT и mastered.
     *
     * Вызывается после enforceConsistency. Проходит по всем нодам:
     * если она mastered — пропускает; иначе ставит available, если canTake,
     * и locked в противном случае.
     */
    recalcAvailable() {
        for (const n of this.nodes.values()) {
            if (n.id === "ROOT") continue;
            if (this.getStatus(n.id) === NodeStatus.MASTERED) continue;
            this.setStatus(
                n.id,
                this.canTake(n.id) ? NodeStatus.AVAILABLE : NodeStatus.LOCKED
            );
        }
    }

    // ============================================================
    // Кольца
    // ============================================================

    /**
     * Добавляет кольцо в список.
     * @param {Ring} ring
     */
    addRing(ring) {
        this.rings.push(ring);
    }

    /**
     * Ищет кольцо по id.
     * @param {string} id
     * @returns {Ring | undefined}
     */
    getRing(id) {
        return this.rings.find(r => r.id === id);
    }

    /**
     * Удаляет кольцо по id.
     * @param {string} id
     * @returns {boolean} — true, если кольцо было и удалено
     */
    removeRing(id) {
        const idx = this.rings.findIndex(r => r.id === id);
        if (idx === -1) return false;
        this.rings.splice(idx, 1);
        return true;
    }

    // ============================================================
    // Связи (LINKS)
    // ============================================================

    /**
     * Строит связи из нод и колец. Полностью пересобирает this.links.
     *
     * Логика:
     * 1. Для каждой ноды и каждого её родителя — tree-связь
     *    (кроме случаев, когда оба в одном кольце — там связь по кольцу,
     *    и кроме случая, когда нода — big-нода кольца: к ней ведёт exit_to_big).
     * 2. Для каждого кольца — ring-связи между соседними small-нодами.
     *    Последняя связь помечается isClosing = true (замыкающая).
     * 3. Для каждого кольца с big — exit_to_big от exit к big.
     *    Если exit не задан или не подходит, он вычисляется автоматически.
     */
    buildLinks() {
        this.links = [];
        const nodeToRing = new Map();
        this.rings.forEach(r => r.small.forEach(s => nodeToRing.set(s, r.id)));
        const ringBigs = new Set();
        this.rings.forEach(r => { if (r.big) ringBigs.add(r.big); });

        // 1. Tree-связи
        for (const n of this.nodes.values()) {
            for (const p of (n.parents || [])) {
                if (!this.nodes.has(p)) continue;
                const ringN = nodeToRing.get(n.id);
                const ringP = nodeToRing.get(p);
                if (ringN && ringP && ringN === ringP) continue;
                if (ringBigs.has(n.id)) continue;
                this.links.push(new Link({
                    id: `L_${p}_${n.id}`,
                    from: p,
                    to: n.id,
                    kind: "tree",
                }));
            }
        }

        // 2. Ring-связи + exit_to_big
        for (const ring of this.rings) {
            const len = ring.small.length;
            // Сортируем small по углу относительно среднего позиций small,
            // чтобы ring-связи шли по кругу (не крест-накрест).
            if (ring.small.length > 2) {
                let cx = 0, cy = 0, cnt = 0;
                for (const id of ring.small) {
                    const n = this.getNode(id);
                    if (!n) continue;
                    cx += n.pos[0]; cy += n.pos[1]; cnt++;
                }
                if (cnt > 0) {
                    cx /= cnt; cy /= cnt;
                    ring.small.sort((a, b) => {
                        const na = this.getNode(a), nb = this.getNode(b);
                        if (!na || !nb) return 0;
                        return Math.atan2(na.pos[1] - cy, na.pos[0] - cx) - Math.atan2(nb.pos[1] - cy, nb.pos[0] - cx);
                    });
                }
            }
            for (let i = 0; i < len; i++) {
                const a = ring.small[i];
                const b = ring.small[(i + 1) % len];
                this.links.push(new Link({
                    id: `R_${ring.id}_${a}_${b}`,
                    from: a,
                    to: b,
                    kind: "ring",
                    ringId: ring.id,
                    isClosing: i === len - 1,
                }));
            }

            if (ring.big && this.nodes.has(ring.big)) {
                const bigNode = this.getNode(ring.big);
                if (!bigNode) continue;
                let ex = ring.exit;
                const parentsBig = bigNode.parents || [];
                if (!ex || !ring.small.includes(ex) || !parentsBig.includes(ex)) {
                    ex = ring.small.find(s => parentsBig.includes(s)) || ring.small[0] || null;
                    ring.exit = ex;
                }
                if (ex) {
                    this.links.push(new Link({
                        id: `L_${ring.id}_exit_to_big`,
                        from: ex,
                        to: ring.big,
                        kind: "exit_to_big",
                        ringId: ring.id,
                    }));
                }
            }
        }
    }
}