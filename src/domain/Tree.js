// @ts-check

import { Node } from "./Node.js";
import { Ring } from "./Ring.js";
import { Link } from "./Link.js";
import { NodeStatus, NodeSize } from "./enums.js";

/**
 * Агрегат домена: хранит всё дерево (ноды, кольца, связи, статусы)
 * и содержит ВСЮ логику правил.
 *
 * Это единственное место, где живут правила «можно ли взять ноду»,
 * «можно ли снять», «какие ноды доступны». Никакого DOM, никакого
 * Supabase, никакого localStorage — только чистые данные и правила.
 *
 * Это позволяет тестировать всю логику прогресса без браузера.
 */
export class Tree {
    constructor() {
        /** @type {Map<string, Node>} */
        this.nodes = new Map();

        /** @type {Ring[]} */
        this.rings = [];

        /** @type {Link[]} */
        this.links = [];

        /** @type {Map<string, string>} */
        this.status = new Map();
    }

    // ============================================================
    // CRUD нод
    // ============================================================

    /**
     * Добавляет ноду. Если с таким id уже есть — заменяет.
     * Статус новой ноды: ROOT → mastered, остальные → locked.
     *
     * @param {Node} node
     */
    addNode(node) {
        this.nodes.set(node.id, node);
        if (!this.status.has(node.id)) {
            this.status.set(node.id, node.id === "ROOT" ? NodeStatus.MASTERED : NodeStatus.LOCKED);
        }
    }

    /**
     * Удаляет ноду по id. Не трогает rings/links —
     * это задача TreeService (он вызовет rebuildLinks).
     *
     * @param {string} id
     * @returns {boolean} — true, если нода была и удалена
     */
    removeNode(id) {
        if (id === "ROOT") return false;
        const existed = this.nodes.delete(id);
        this.status.delete(id);
        return existed;
    }

    /**
     * @param {string} id
     * @returns {Node | undefined}
     */
    getNode(id) {
        return this.nodes.get(id);
    }

    /**
     * @returns {Node[]}
     */
    allNodes() {
        return [...this.nodes.values()];
    }

    // ============================================================
    // Статусы
    // ============================================================

    /**
     * @param {string} id
     * @returns {string}
     */
    getStatus(id) {
        return this.status.get(id) || NodeStatus.LOCKED;
    }

    /**
     * @param {string} id
     * @param {string} st
     */
    setStatus(id, st) {
        if (!this.nodes.has(id)) return;
        this.status.set(id, st);
    }

    /**
     * Возвращает список id всех mastered-нод.
     * Используется для сохранения прогресса.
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
     * Все потомки ноды (не только прямые дети, а вся ветка вниз).
     * Использует обход в глубину. Защищён от циклов через visited.
     *
     * @param {string} id
     * @returns {string[]}
     */
    /**
 * Все потомки ноды (не только прямые дети, а вся ветка вниз).
 * Использует обход в глубину. Защищён от циклов через visited.
 *
 * @param {string} id
 * @returns {string[]}
 */
    /**
 * Все потомки ноды (не только прямые дети, а вся ветка вниз).
 * Использует обход в глубину. Защищён от циклов через visited.
 *
 * @param {string} id
 * @returns {string[]}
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
            // Явная проверка: pop() может вернуть undefined,
            // хотя while гарантирует непустой стек. Это успокаивает проверку типов.
            if (cur === undefined) break;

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
     * Прямые дети ноды.
     *
     * @param {string} id
     * @returns {string[]}
     */
    childrenOf(id) {
        const out = [];
        for (const n of this.nodes.values()) {
            if ((n.parents || []).includes(id)) out.push(n.id);
        }
        return out;
    }

    /**
     * Есть ли у ноды mastered-потомки.
     * Нужно для canUnlearn: нельзя снять mastered, если кто-то из потомков mastered.
     *
     * @param {string} id
     * @returns {boolean}
     */
    hasMasteredDescendant(id) {
        return this.descendantsOf(id).some(d => this.getStatus(d) === NodeStatus.MASTERED);
    }

    /**
     * Доступен ли хаб (boss/fork), у которого есть кольца.
     * Хаб доступен, когда ВСЕ small-ноды его колец mastered.
     *
     * @param {string} hubId
     * @returns {boolean}
     */
    hubAvailable(hubId) {
        const rings = this.rings.filter(r => r.big === hubId);
        if (rings.length === 0) {
            // Нет колец — хаб работает как обычная нода: все parents mastered
            const n = this.getNode(hubId);
            if (!n) return false;
            return (n.parents || []).every(p => this.getStatus(p) === NodeStatus.MASTERED);
        }
        // Есть кольца — все small во всех кольцах должны быть mastered
        const all = new Set();
        rings.forEach(r => r.small.forEach(s => all.add(s)));
        return [...all].every(id => this.getStatus(id) === NodeStatus.MASTERED);
    }

    /**
     * Можно ли взять (открыть) ноду.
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
        return (n.parents || []).every(p => this.getStatus(p) === NodeStatus.MASTERED);
    }

    /**
     * Можно ли снять отметку mastered.
     * Нельзя, если есть mastered-потомки (иначе нарушится логика).
     *
     * @param {string} id
     * @returns {boolean}
     */
    canUnlearn(id) {
        return !this.hasMasteredDescendant(id);
    }

    /**
     * Приводит статусы в согласованное состояние.
     * Если нода mastered, но canTake(id) === false (например, родитель
     * снят) — сбрасывает в locked. Повторяет, пока есть изменения.
     *
     * Это устраняет рассинхрон, который мог возникнуть при загрузке
     * из БД или при удалении родителя.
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
     * кроме ROOT и mastered. Вызывается после enforceConsistency.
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
     * @param {Ring} ring
     */
    addRing(ring) {
        this.rings.push(ring);
    }

    /**
     * @param {string} id
     * @returns {Ring | undefined}
     */
    getRing(id) {
        return this.rings.find(r => r.id === id);
    }

    /**
     * Удаляет кольцо по id.
     * @param {string} id
     * @returns {boolean}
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
     * Строит LINKS из nodes + rings.
     *
     * Логика:
     * 1. Для каждой ноды и каждого её родителя — tree-связь
     *    (кроме случаев, когда оба в одном кольце — там связь по кольцу)
     * 2. Для каждого кольца — ring-связи между соседними small
     * 3. Для каждого кольца с big — exit_to_big от exit к big
     *
     * Вызывается после любых изменений nodes/rings.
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
                // Если оба в одном кольце — связь по кольцу, не tree
                if (ringN && ringP && ringN === ringP) continue;
                // Если n — big-нода кольца, tree-связь не нужна (есть exit_to_big)
                if (ringBigs.has(n.id)) continue;
                this.links.push(new Link({
                    id: `L_${p}_${n.id}`,
                    from: p,
                    to: n.id,
                    kind: "tree",
                }));
            }
        }

        // 2. Ring-связи
        for (const ring of this.rings) {
            const len = ring.small.length;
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

            // 3. exit_to_big
            if (ring.big && this.nodes.has(ring.big)) {

                let ex = ring.exit;
                const bigNode = this.getNode(ring.big);
                if (!bigNode) continue;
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