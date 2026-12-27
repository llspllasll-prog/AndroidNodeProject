// @ts-check

import { NodeStatus, NodeSize } from "../domain/enums.js";
import { arcPath, arcPathOut, smoothPolygonPath, autoBendSign } from "../domain/geometry.js";

const NS = "http://www.w3.org/2000/svg";
const W = 2600;
const H = 2700;

/**
 * View для SVG-графа.
 *
 * Отвечает за:
 * - создание и обновление SVG-элементов (ноды, связи, подписи)
 * - зум/пан (viewBox)
 * - обработку событий (click, drag, selection, wheel, touch)
 * - вызов колбэков, которые назначил Controller
 *
 * НЕ знает про Domain-правила (canTake и т.д.) и про сервисы.
 * Просто рисует то, что ему передали.
 */
export class TreeView {
    /**
     * @param {Object} deps
     * @param {SVGSVGElement} deps.svg
     * @param {HTMLElement} deps.wrap
     * @param {() => Object} deps.theme — функция, возвращающая цвета темы
     */
    constructor({ svg, wrap, theme }) {
        this.svg = svg;
        this.wrap = wrap;
        this.theme = theme;

        /** @type {Object<string, SVGGElement>} */
        this.nodeEls = {};

        /** @type {Object<string, SVGPathElement>} */
        this.linkEls = {};

        /** @type {Set<string>} */
        this.selected = new Set();

        /** @type {{ x: number, y: number, w: number, h: number }} */
        this.vb = { x: 0, y: 0, w: W, h: H };

        // Колбэки, которые назначит Controller
        /** @type {((id: string) => void) | null} */
        this.onNodeClick = null;
        /** @type {((id: string) => void) | null} */
        this.onNodeDblClick = null;
        /** @type {((id: string, dx: number, dy: number) => void) | null} */
        this.onNodeDrag = null;
        /** @type {(() => void) | null} */
        this.onNodeDragEnd = null;
        /** @type {((ids: Set<string>) => void) | null} */
        this.onSelectionChange = null;
        /** @type {((dx: number, dy: number) => void) | null} */
        this.onCanvasPan = null;
        /** @type {((factor: number, x: number, y: number) => void) | null} */
        this.onCanvasZoom = null;
        /** @type {((e: KeyboardEvent) => void) | null} */
        this.onKey = null;

        // Drag-состояние
        /** @type {any} */
        this.drag = null;

        // Таймер клика (чтобы отличить одиночный от двойного)
        /** @type {number | null} */
        this.clickTimer = null;
        /** @type {string | null} */
        this.pendingClickId = null;
        /** @type {boolean} */
        this.dblClickPending = false;

        this._initSvg();
        this._bindEvents();
    }

    /**
     * Инициализация SVG: defs, группы, viewBox.
     * @private
     */
    _initSvg() {
        // defs с фильтром свечения для выделения
        const defs = document.createElementNS(NS, "defs");
        defs.innerHTML = `<filter id="selGlow">
      <feGaussianBlur stdDeviation="6" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>`;
        this.svg.appendChild(defs);

        // Группа для рамки выделения
        const gSelection = document.createElementNS(NS, "g");
        this.svg.appendChild(gSelection);

        this.selRect = document.createElementNS(NS, "rect");
        this.selRect.setAttribute("fill", "rgba(229,193,90,0.08)");
        this.selRect.setAttribute("stroke", "var(--sel-border, #e5c15a)");
        this.selRect.setAttribute("stroke-width", "1.5");
        this.selRect.setAttribute("stroke-dasharray", "6 4");
        this.selRect.setAttribute("pointer-events", "none");
        this.selRect.setAttribute("display", "none");
        gSelection.appendChild(this.selRect);

        // Группы для связей, нод, подписей
        this.gEdges = document.createElementNS(NS, "g");
        this.gNodes = document.createElementNS(NS, "g");
        this.gLabels = document.createElementNS(NS, "g");
        this.svg.append(this.gEdges, this.gNodes, this.gLabels);

        this.svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    }

    /**
     * Подключить обработчики событий.
     * @private
     */
    _bindEvents() {
        this.wrap.addEventListener("mousedown", (e) => this._onMouseDown(e));
        window.addEventListener("mousemove", (e) => this._onMouseMove(e));
        window.addEventListener("mouseup", (e) => this._onMouseUp(e));
        this.gNodes.addEventListener("dblclick", (e) => this._onDblClick(e));
        this.wrap.addEventListener("wheel", (e) => this._onWheel(e), { passive: false });
        window.addEventListener("keydown", (e) => {
            if (this.onKey) this.onKey(e);
        });
    }

    // ============================================================
    // Публичный API
    // ============================================================

    /**
     * Полная отрисовка дерева.
     * @param {import("../domain/Tree.js").Tree} tree
     * @param {Set<string>} selected
     */
    render(tree, selected) {
        this.selected = selected;

        // Пересоздаём все ноды (простой путь — потом можно оптимизировать)
        this.gNodes.innerHTML = "";
        this.gLabels.innerHTML = "";
        this.nodeEls = {};

        for (const node of tree.allNodes()) {
            this._createNodeVisual(node);
        }

        // Пересоздаём связи
        this.gEdges.innerHTML = "";
        this.linkEls = {};
        for (const link of tree.links) {
            this._drawLink(link, tree);
        }

        // Обновляем цвета/статусы
        this._refreshColors(tree, selected);
    }

    /**
     * Точечное обновление одной ноды (позиция).
     * @param {string} id
     */
    updateNode(id) {
        const g = this.nodeEls[id];
        if (!g) return;
        // Просто обновляем позицию — вся логика внутри updateNodeVisual
        // (нужен доступ к Node, поэтому этот метод вызывается после мутации node.pos
        //  и Controller передаёт id; для простоты — полный render в контроллере)
        // TODO: точечное обновление
    }

    /**
     * Точечное обновление связей, касающихся ноды.
     * @param {string} id
     */
    updateLinksFor(id) {
        // TODO: точечное обновление
    }

    /**
     * Показать сообщение (alert).
     * @param {string} text
     */
    showMessage(text) {
        alert(text);
    }

    /**
     * Открыть модалку редактирования (делегируется ModalView).
     * @param {string} id
     */
    openEditModal(id) {
        // TODO: делегировать ModalView
    }

    /**
     * Панорама.
     * @param {number} dx
     * @param {number} dy
     */
    pan(dx, dy) {
        this.vb.x += dx;
        this.vb.y += dy;
        this.svg.setAttribute("viewBox", `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`);
    }

    /**
     * Зум.
     * @param {number} factor
     * @param {number} x
     * @param {number} y
     */
    zoom(factor, x, y) {
        // TODO: реализовать
    }

    // ============================================================
    // Отрисовка нод
    // ============================================================

    /**
     * Создать SVG-элемент ноды.
     * @param {import("../domain/Node.js").Node} node
     * @private
     */
    _createNodeVisual(node) {
        const g = this._shapeFor(node);
        this.gNodes.appendChild(g);
        this.nodeEls[node.id] = g;


        const r = node.radius();
        const [cx, cy] = node.pos;

        const label = document.createElementNS(NS, "text");
        label.setAttribute("x", String(cx));
        label.setAttribute("y", String(cy + r + 12));
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("fill", node.size === NodeSize.BOSS ? this.theme().labelBoss : this.theme().labelFg);
        label.setAttribute("font-size", node.size === NodeSize.BOSS ? "9" : "8");
        label.setAttribute("font-weight", "bold");
        label.setAttribute("pointer-events", "none");
        label.textContent = node.id.length > 14 ? node.id.slice(0, 14) + "…" : node.id;
        this.gLabels.appendChild(label);
        // @ts-ignore
        g._label = label;
    }

    /**
     * Создать форму ноды (circle, diamond, hexagon, star).
     * @param {import("../domain/Node.js").Node} node
     * @returns {SVGGElement}
     * @private
     */
    _shapeFor(node) {
        const g = document.createElementNS(NS, "g");
        const r = node.radius();
        const [cx, cy] = node.pos;
        const t = this.theme();

        const makeEl = (tag, attrs) => {
            const e = document.createElementNS(NS, tag);
            for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
            return e;
        };

        if (node.size === NodeSize.SMALL) {
            g.appendChild(makeEl("circle", {
                cx, cy, r,
                fill: t.nodeFill,
                stroke: node.color,
                "stroke-width": 1.2,
                class: "outer",
            }));
            g.appendChild(makeEl("circle", { cx, cy, r: r * 0.45, fill: node.color, opacity: 0.9, class: "core" }));
            g.appendChild(makeEl("circle", { cx: cx - r * 0.25, cy: cy - r * 0.25, r: r * 0.15, fill: "#fff", opacity: 0.7, class: "spark" }));

        } else if (node.size === NodeSize.SKILL) {
            /** @type {[number, number][]} */
            const pts = [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]];
            g.appendChild(makeEl("path", {
                d: smoothPolygonPath(pts, 4),
                fill: t.nodeFill,
                stroke: node.color,
                "stroke-width": 1.8,
                class: "shape",
            }));
            const ir = r * 0.42;
            /** @type {[number, number][]} */
            const ipts = [[cx, cy - ir], [cx + ir, cy], [cx, cy + ir], [cx - ir, cy]];
            g.appendChild(makeEl("path", {
                d: smoothPolygonPath(ipts, 3),
                fill: node.color,
                opacity: 0.9,
                class: "core",
            }));

        } else if (node.size === NodeSize.FORK) {
            /** @type {[number, number][]} */
            const pts = [];
            for (let i = 0; i < 6; i++) {
                const a = Math.PI / 3 * i - Math.PI / 2;
                pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
            }
            g.appendChild(makeEl("path", {
                d: smoothPolygonPath(pts, 6),
                fill: t.nodeFill,
                stroke: node.color,
                "stroke-width": 2,
                class: "shape",
            }));
            g.appendChild(makeEl("circle", { cx, cy, r: r * 0.32, fill: node.color, opacity: 0.9, class: "core" }));

        } else {
            // BOSS
            g.appendChild(makeEl("circle", { cx, cy, r: r * 1.5, fill: node.color, opacity: 0, class: "glow" }));
            /** @type {[number, number][]} */
            const pts = [];
            for (let i = 0; i < 16; i++) {
                const rad = i % 2 === 0 ? r : r * 0.55;
                const a = Math.PI * i / 8 - Math.PI / 2;
                pts.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)]);
            }
            g.appendChild(makeEl("path", {
                d: smoothPolygonPath(pts, 6),
                fill: t.nodeBigFill,
                stroke: node.color,
                "stroke-width": 2,
                class: "star",
            }));
        }

        // Кольцо выделения
        g.appendChild(makeEl("circle", {
            cx, cy, r: r + 6,
            fill: "none",
            stroke: t.selBorder,
            "stroke-width": 3,
            "stroke-dasharray": "6 4",
            opacity: 0,
            "pointer-events": "none",
            class: "sel-ring",
        }));

        g.dataset.id = node.id;
        g.style.cursor = "pointer";
        return g;
    }

    // ============================================================
    // Отрисовка связей
    // ============================================================

    /**
     * @param {import("../domain/Link.js").Link} link
     * @param {import("../domain/Tree.js").Tree} tree
     * @private
     */
    _drawLink(link, tree) {
        const fromNode = tree.getNode(link.from);
        const toNode = tree.getNode(link.to);
        if (!fromNode || !toNode) return;

        const path = document.createElementNS(NS, "path");
        path.setAttribute("d", this._linkPathD(link, tree));
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", this.theme().linkTree);
        path.setAttribute("stroke-width", "1.2");
        path.setAttribute("opacity", "0.65");
        path.setAttribute("stroke-linejoin", "round");
        path.setAttribute("stroke-linecap", "round");
        path.dataset.from = link.from;
        path.dataset.to = link.to;
        path.dataset.kind = link.kind;
        path.dataset.ring = link.ringId || "";
        path.dataset.closing = link.isClosing ? "1" : "0";
        path.dataset.linkId = link.id;

        this.gEdges.appendChild(path);
        this.linkEls[link.id] = path;
    }

    /**
     * @param {import("../domain/Link.js").Link} link
     * @param {import("../domain/Tree.js").Tree} tree
     * @returns {string}
     * @private
     */
    _linkPathD(link, tree) {
        const nA = tree.getNode(link.from);
        const nB = tree.getNode(link.to);
        if (!nA || !nB) return "";

        const pA = nA.pos;
        const pB = nB.pos;

        if (link.kind === "ring") {
            const ring = tree.getRing(link.ringId || "");
            if (ring && ring.shape === "circle") {
                const bend = Math.max(18, (ring.radius || 100) * 0.35);
                return arcPathOut(pA, pB, ring.center, bend);
            }
            return arcPath(pA, pB, 22, true);
        }

        if (link.kind === "exit_to_big") {
            const ring = tree.getRing(link.ringId || "");
            if (ring && ring.shape === "circle") {
                const bend = Math.max(18, (ring.radius || 100) * 0.35);
                return arcPathOut(pA, pB, ring.center, bend);
            }
            const cw = autoBendSign(pA, pB) > 0;
            return arcPath(pA, pB, 22, cw);
        }

        const cw = autoBendSign(pA, pB) > 0;
        return arcPath(pA, pB, 22, cw);
    }

    // ============================================================
    // Обновление цветов/статусов
    // ============================================================

    /**
     * Обновить цвета и статусы всех нод и связей.
     * @param {import("../domain/Tree.js").Tree} tree
     * @param {Set<string>} selected
     * @private
     */
    _refreshColors(tree, selected) {
        const t = this.theme();

        for (const node of tree.allNodes()) {
            const g = this.nodeEls[node.id];
            if (!g) continue;

            const st = tree.getStatus(node.id);
            const isBig = node.isBig();

            g.setAttribute("opacity", st === NodeStatus.LOCKED ? (isBig ? "0.65" : "0.55") : "1");

            const main = g.querySelector(".outer, .shape, .star");
            if (main) {
                if (st === NodeStatus.MASTERED) {
                    main.setAttribute("stroke", t.mastered);
                    main.setAttribute("stroke-width", "2.4");
                    main.removeAttribute("stroke-dasharray");
                    if (node.size === NodeSize.BOSS) main.setAttribute("fill", t.starDoneFill);
                } else if (st === NodeStatus.AVAILABLE) {
                    main.setAttribute("stroke", t.available);
                    main.setAttribute("stroke-width", "2");
                    main.setAttribute("stroke-dasharray", "4 2");
                } else {
                    main.setAttribute("stroke", node.color);
                    main.setAttribute("stroke-width", node.size === NodeSize.SMALL ? "1.4" : "1.6");
                    main.removeAttribute("stroke-dasharray");
                }
            }

            if (node.size === NodeSize.BOSS) {
                const glow = g.querySelector(".glow");
                if (glow) glow.setAttribute("opacity", st === NodeStatus.MASTERED ? "0.15" : "0");
            }

            const selRing = g.querySelector(".sel-ring");
            if (selRing) {
                selRing.setAttribute("stroke", t.selBorder);
                selRing.setAttribute("opacity", selected.has(node.id) ? "0.95" : "0");
                selRing.setAttribute("stroke-width", selected.has(node.id) ? "3.5" : "0");
            }
            if (selected.has(node.id)) g.setAttribute("filter", "url(#selGlow)");
            else g.removeAttribute("filter");
        }

        // Связи
        this.gEdges.querySelectorAll("path").forEach((l) => {
            const path = /** @type {SVGPathElement} */ (l);
            const kind = path.dataset.kind;
            const from = path.dataset.from;
            const to = path.dataset.to;
            const ringId = path.dataset.ring;
            const closing = path.dataset.closing === "1";

            if (kind === "ring") {
                const ring = tree.getRing(ringId || "");
                if (!ring) return;
                const allMastered = ring.small.every(s => tree.getStatus(s) === NodeStatus.MASTERED);
                const aM = tree.getStatus(from || "") === NodeStatus.MASTERED;
                const bM = tree.getStatus(to || "") === NodeStatus.MASTERED;
                if (closing) {
                    if (allMastered) {
                        path.setAttribute("stroke", t.linkDone);
                        path.setAttribute("opacity", "0.95");
                        path.setAttribute("stroke-width", "2.2");
                        path.removeAttribute("stroke-dasharray");
                    } else {
                        path.setAttribute("stroke", t.linkIdle);
                        path.setAttribute("opacity", "0.45");
                        path.setAttribute("stroke-dasharray", "6 4");
                    }
                } else {
                    if (aM && bM) {
                        path.setAttribute("stroke", t.linkDone);
                        path.setAttribute("opacity", "0.9");
                        path.setAttribute("stroke-width", "1.8");
                    } else if (aM || bM) {
                        path.setAttribute("stroke", t.linkMid);
                        path.setAttribute("opacity", "0.7");
                    } else {
                        path.setAttribute("stroke", t.linkTree);
                        path.setAttribute("opacity", "0.55");
                    }
                }
            } else if (kind === "exit_to_big") {
                const ring = tree.getRing(ringId || "");
                if (!ring) return;
                const allMastered = ring.bigParents.every(s => tree.getStatus(s) === NodeStatus.MASTERED);
                if (allMastered) {
                    path.setAttribute("stroke", t.linkDone);
                    path.setAttribute("opacity", "0.95");
                    path.setAttribute("stroke-width", "2");
                    path.removeAttribute("stroke-dasharray");
                } else {
                    path.setAttribute("stroke", t.linkIdle);
                    path.setAttribute("opacity", "0.4");
                    path.setAttribute("stroke-dasharray", "6 4");
                }
            } else if (kind === "tree") {
                if (tree.getStatus(from || "") === NodeStatus.MASTERED && tree.getStatus(to || "") === NodeStatus.MASTERED) {
                    path.setAttribute("stroke", t.linkDone);
                    path.setAttribute("opacity", "0.9");
                    path.setAttribute("stroke-width", "1.6");
                } else if (tree.getStatus(from || "") === NodeStatus.MASTERED) {
                    path.setAttribute("stroke", t.linkMid);
                    path.setAttribute("opacity", "0.65");
                } else {
                    path.setAttribute("stroke", t.linkIdle);
                    path.setAttribute("opacity", "0.35");
                }
            }
        });
    }

    // ============================================================
    // События мыши
    // ============================================================

    /**
     * @param {MouseEvent} e
     * @private
     */
    _onMouseDown(e) {
        const target = /** @type {Element} */ (e.target);
        const g = target.closest("[data-id]");
        if (g && e.button === 0) {
            const id = /** @type {HTMLElement} */ (g).dataset.id;
            if (this.clickTimer) {
                clearTimeout(this.clickTimer);
                this.clickTimer = null;
                this.dblClickPending = true;
            }
            // Выделение
            if (!e.shiftKey) {
                this.selected.clear();
                this.selected.add(id);
                if (this.onSelectionChange) this.onSelectionChange(new Set(this.selected));
            }
            this.drag = {
                kind: "node",
                nodeId: id,
                start: { x: e.clientX, y: e.clientY },
                moved: false,
            };
            return;
        }

        // Клик по пустому — панорама
        if (this.clickTimer) {
            clearTimeout(this.clickTimer);
            this.clickTimer = null;
        }
        if (!e.shiftKey) {
            this.selected.clear();
            if (this.onSelectionChange) this.onSelectionChange(new Set());
        }
        this.drag = {
            kind: "pan",
            start: { x: e.clientX, y: e.clientY },
            vbStart: { x: this.vb.x, y: this.vb.y },
        };
        this.wrap.classList.add("panning");
    }

    /**
     * @param {MouseEvent} e
     * @private
     */
    _onMouseMove(e) {
        if (!this.drag) return;

        if (this.drag.kind === "pan") {
            const rect = this.svg.getBoundingClientRect();
            const dx = (e.clientX - this.drag.start.x) * (this.vb.w / rect.width);
            const dy = (e.clientY - this.drag.start.y) * (this.vb.h / rect.height);
            this.pan(-dx, -dy);
            return;
        }

        if (this.drag.kind === "node") {
            const dx = e.clientX - this.drag.start.x;
            const dy = e.clientY - this.drag.start.y;
            if (!this.drag.moved && Math.hypot(dx, dy) < 4) return;
            this.drag.moved = true;
            this.wrap.classList.add("dragging-node");

            const rect = this.svg.getBoundingClientRect();
            const dxSvg = dx * (this.vb.w / rect.width);
            const dySvg = dy * (this.vb.h / rect.height);

            if (this.onNodeDrag) {
                this.onNodeDrag(this.drag.nodeId, dxSvg, dySvg);
                // Сбрасываем старт, чтобы dx/dy были относительными
                this.drag.start = { x: e.clientX, y: e.clientY };
            }
        }
    }

    /**
     * @param {MouseEvent} e
     * @private
     */
    _onMouseUp(e) {
        if (!this.drag) return;

        if (this.drag.kind === "pan") {
            this.wrap.classList.remove("panning");
            this.drag = null;
            return;
        }

        if (this.drag.kind === "node") {
            this.wrap.classList.remove("dragging-node");
            if (!this.drag.moved) {
                const id = this.drag.nodeId;
                if (this.dblClickPending) {
                    this.dblClickPending = false;
                } else {
                    this.pendingClickId = id;
                    this.clickTimer = window.setTimeout(() => {
                        this.clickTimer = null;
                        const clickId = this.pendingClickId;
                        this.pendingClickId = null;
                        if (clickId && this.onNodeClick) this.onNodeClick(clickId);
                    }, 260);
                }
            } else {
                if (this.onNodeDragEnd) this.onNodeDragEnd();
            }
            this.drag = null;
        }
    }

    /**
     * @param {MouseEvent} e
     * @private
     */
    _onDblClick(e) {
        const target = /** @type {Element} */ (e.target);
        const g = target.closest("[data-id]");
        if (!g) return;
        const id = /** @type {HTMLElement} */ (g).dataset.id;
        if (this.onNodeDblClick) this.onNodeDblClick(id);
    }

    /**
     * @param {WheelEvent} e
     * @private
     */
    _onWheel(e) {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.1 : 0.9;
        const rect = this.svg.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const wx = this.vb.x + (mx / rect.width) * this.vb.w;
        const wy = this.vb.y + (my / rect.height) * this.vb.h;
        this.vb.w *= factor;
        this.vb.h *= factor;
        this.vb.x = wx - (mx / rect.width) * this.vb.w;
        this.vb.y = wy - (my / rect.height) * this.vb.h;
        this.svg.setAttribute("viewBox", `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`);
        if (this.onCanvasZoom) this.onCanvasZoom(factor, e.clientX, e.clientY);
    }
}