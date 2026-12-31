// @ts-check

import { NodeStatus, NodeSize } from "../domain/enums.js";
import { arcPath, arcPathOut, smoothPolygonPath, autoBendSign } from "../domain/geometry.js";

const NS = "http://www.w3.org/2000/svg";
const W = 2600;
const H = 2700;

/**
 * View для SVG-графа.
 */
export class TreeView {
    /**
     * @param {Object} deps
     * @param {any} deps.svg
     * @param {any} deps.wrap
     * @param {() => any} deps.theme
     */
    constructor({ svg, wrap, theme }) {
        this.svg = svg;
        this.wrap = wrap;

        /** @type {() => any} */
        this.theme = theme;

        /** @type {Record<string, SVGGElement>} */
        this.nodeEls = {};
        /** @type {Record<string, SVGPathElement>} */
        this.linkEls = {};
        /** @type {Set<string>} */
        this.selected = new Set();
        /** @type {{ x: number, y: number, w: number, h: number }} */
        this.vb = { x: 0, y: 0, w: W, h: H };
        /** @type {Set<string>} */
        this.activeNodeIds = new Set();

        this.onNodeClick = null;
        this.onNodeDblClick = null;
        this.onNodeHover = null;
        this.onNodeLeave = null;
        this.onNodeDrag = null;
        this.onNodeDragEnd = null;
        this.onSelectionChange = null;
        this.onCanvasPan = null;
        this.onCanvasZoom = null;
        this.onKey = null;
        this.onNodeContextMenu = null;

        /** @type {any} */
        this.drag = null;
        /** @type {number | null} */
        this.clickTimer = null;
        /** @type {string | null} */
        this.pendingClickId = null;
        /** @type {boolean} */
        this.dblClickPending = false;

        /** @type {any} */
        this.touchPan = null;
        /** @type {any} */
        this.pinch = null;

        this._initSvg();
        this._bindEvents();
    }

    _initSvg() {
        const defs = document.createElementNS(NS, "defs");
        defs.innerHTML = `<filter id="selGlow">
      <feGaussianBlur stdDeviation="6" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>`;
        this.svg.appendChild(defs);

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

        this.gEdges = document.createElementNS(NS, "g");
        this.gNodes = document.createElementNS(NS, "g");
        this.gLabels = document.createElementNS(NS, "g");
        this.svg.append(this.gEdges, this.gNodes, this.gLabels);

        this.svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    }

    /** @private */
    _bindEvents() {
        this.wrap.addEventListener("mousedown", (e) => this._onMouseDown(e));
        window.addEventListener("mousemove", (e) => this._onMouseMove(e));
        window.addEventListener("mouseup", () => this._onMouseUp());

        this.gNodes.addEventListener("contextmenu", (e) => {
            const target = /** @type {Element} */ (e.target);
            const g = target.closest("[data-id]");
            if (!g) return;
            e.preventDefault();
            const id = /** @type {HTMLElement} */ (g).dataset.id;
            if (this.onNodeContextMenu) this.onNodeContextMenu(id, e);
        });

        this.gNodes.addEventListener("dblclick", (e) => {
            e.stopPropagation();
            this._onDblClick(e);
        });

        this.wrap.addEventListener("wheel", (e) => this._onWheel(e), { passive: false });
        window.addEventListener("keydown", (e) => {
            if (this.onKey) this.onKey(e);
        });

        // Touch: pan, pinch-zoom, tap
        this.wrap.addEventListener("touchstart", (e) => this._onTouchStart(e), { passive: false });
        this.wrap.addEventListener("touchmove", (e) => this._onTouchMove(e), { passive: false });
        this.wrap.addEventListener("touchend", (e) => this._onTouchEnd(e), { passive: false });

        this.gNodes.addEventListener("mousemove", (e) => {
            const target = /** @type {Element} */ (e.target);
            const g = target.closest("[data-id]");
            if (!g) {
                if (this.onNodeLeave) this.onNodeLeave();
                return;
            }
            const id = /** @type {HTMLElement} */ (g).dataset.id;
            if (this.onNodeHover) this.onNodeHover(id, e);
        });
        this.gNodes.addEventListener("mouseleave", () => {
            if (this.onNodeLeave) this.onNodeLeave();
        });
    }

    /**
     * Установить активные ноды (у них будет пульсировать аура).
     * @param {Iterable<string>} ids
     */
    setActiveNodes(ids) {
        this.activeNodeIds = new Set(ids);
        for (const [nid, g] of Object.entries(this.nodeEls)) {
            const aura = g.querySelector(".aura");
            if (aura) {
                if (this.activeNodeIds.has(nid)) aura.classList.add("active");
                else aura.classList.remove("active");
            }
        }
    }

    /**
     * Временно подсветить ноду (например, при переходе из поиска).
     * @param {string} id
     * @param {number} [duration=1500]
     */
    flashNode(id, duration = 1500) {
        const g = this.nodeEls[id];
        if (!g) return;

        const ring = g.querySelector(".sel-ring");
        if (!ring) return;

        ring.setAttribute("stroke", "#ffffff");
        ring.setAttribute("opacity", "1");
        ring.setAttribute("stroke-width", "5");

        window.setTimeout(() => {
            const t = this.theme();
            if (!this.selected.has(id)) {
                ring.setAttribute("stroke", t.selBorder);
                ring.setAttribute("opacity", "0");
                ring.setAttribute("stroke-width", "0");
            } else {
                ring.setAttribute("stroke", t.selBorder);
                ring.setAttribute("opacity", "0.95");
                ring.setAttribute("stroke-width", "3.5");
            }
        }, duration);
    }

    /**
     * @param {import("../domain/Tree.js").Tree} tree
     * @param {Set<string>} selected
     */
    render(tree, selected) {
        this.selected = selected;

        this.gNodes.innerHTML = "";
        this.gLabels.innerHTML = "";
        this.nodeEls = {};
        this.labelEls = new WeakMap();

        for (const node of tree.allNodes()) {
            this._createNodeVisual(node);
        }

        this.gEdges.innerHTML = "";
        this.linkEls = {};
        for (const link of tree.links) {
            this._drawLink(link, tree);
        }

        this._refreshColors(tree, selected);
    }

    /**
     * @param {import("../domain/Tree.js").Tree} tree
     * @param {Set<string>} selected
     */
    /**
 * @param {import("../domain/Tree.js").Tree} tree
 * @param {Set<string>} selected
 */
    refreshColors(tree, selected) {
        // 1. Удаляем DOM-элементы нод, которых больше нет
        for (const id of Object.keys(this.nodeEls)) {
            if (!tree.getNode(id)) {
                const g = this.nodeEls[id];
                if (g) {
                    const lbl = this.labelEls.get(g);
                    if (lbl && lbl.parentNode) lbl.parentNode.removeChild(lbl);
                    if (g.parentNode) g.parentNode.removeChild(g);
                }
                delete this.nodeEls[id];
            }
        }

        // 2. Добавляем новые ноды
        for (const node of tree.allNodes()) {
            if (!this.nodeEls[node.id]) {
                this._createNodeVisual(node);
            }
        }

        // 3. Связи: удаляем исчезнувшие, добавляем новые (существующие не трогаем)
        const linkIds = new Set(tree.links.map(l => l.id));

        // 3a. Удаляем исчезнувшие
        for (const id of Object.keys(this.linkEls)) {
            if (!linkIds.has(id)) {
                const path = this.linkEls[id];
                if (path && path.parentNode) path.parentNode.removeChild(path);
                delete this.linkEls[id];
            }
        }

        // 3b. Добавляем новые
        for (const link of tree.links) {
            if (!this.linkEls[link.id]) {
                this._drawLink(link, tree);
            }
        }

        // 4. Обновляем цвета/статусы (существующие path — без пересоздания)
        this._refreshColors(tree, selected);
    }

    /**
     * @param {import("../domain/Tree.js").Tree} tree
     * @param {string} id
     */
    updateNode(tree, id) {
        const node = tree.getNode(id);
        const oldG = this.nodeEls[id];
        if (!node || !oldG) return;

        const oldLabel = this.labelEls.get(oldG);
        if (oldLabel && oldLabel.parentNode) oldLabel.parentNode.removeChild(oldLabel);
        if (oldG.parentNode) oldG.parentNode.removeChild(oldG);

        this._createNodeVisual(node);
        this._refreshColors(tree, this.selected);
        this.setActiveNodes(this.activeNodeIds);
    }

    /**
     * @param {import("../domain/Tree.js").Tree} tree
     * @param {string} id
     */
    updateLinksFor(tree, id) {
        for (const link of tree.links) {
            if (link.from !== id && link.to !== id) continue;
            const path = this.linkEls[link.id];
            if (!path) continue;
            path.setAttribute("d", this._linkPathD(link, tree));
        }
    }

    /**
     * @param {number} factor
     * @param {number} clientX
     * @param {number} clientY
     */
    zoom(factor, clientX, clientY) {
        const rect = this.svg.getBoundingClientRect();
        const mx = clientX - rect.left;
        const my = clientY - rect.top;
        const wx = this.vb.x + (mx / rect.width) * this.vb.w;
        const wy = this.vb.y + (my / rect.height) * this.vb.h;
        this.vb.w *= factor;
        this.vb.h *= factor;
        this.vb.x = wx - (mx / rect.width) * this.vb.w;
        this.vb.y = wy - (my / rect.height) * this.vb.h;
        this.svg.setAttribute("viewBox", `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`);
    }

    pan(dx, dy) {
        this.vb.x += dx;
        this.vb.y += dy;
        this.svg.setAttribute("viewBox", `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`);
    }

    /**
 * Показать неблокирующее сообщение (тост) внизу экрана.
 * @param {string} text
 */
    showMessage(text) {
        let toast = document.getElementById("toast");
        if (!toast) {
            toast = document.createElement("div");
            toast.id = "toast";
            toast.style.cssText = `
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%);
        background: var(--panel-bg);
        color: var(--fg);
        border: 1px solid var(--panel-border);
        border-radius: 8px;
        padding: 10px 16px;
        font-size: 13px;
        line-height: 1.4;
        z-index: 300;
        box-shadow: var(--shadow-strong);
        max-width: calc(100vw - 32px);
        text-align: center;
        opacity: 0;
        transition: opacity .2s ease;
        pointer-events: none;
      `;
            document.body.appendChild(toast);
        }
        toast.textContent = text;
        toast.style.opacity = "1";

        // @ts-ignore
        if (this._toastTimer) clearTimeout(this._toastTimer);
        // @ts-ignore
        this._toastTimer = setTimeout(() => {
            toast.style.opacity = "0";
        }, 2500);
    }

    openEditModal() {
        // Делегируется AdminController через onNodeDblClick
    }

    /**
     * @param {number} clientX
     * @param {number} clientY
     * @returns {{ x: number, y: number }}
     * @private
     */
    _screenToSvg(clientX, clientY) {
        const pt = this.svg.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const ctm = this.svg.getScreenCTM();
        if (!ctm) return { x: this.vb.x, y: this.vb.y };
        const p = pt.matrixTransform(ctm.inverse());
        return { x: p.x, y: p.y };
    }

    _createNodeVisual(node) {
        const g = this._shapeFor(node);
        this.gNodes.appendChild(g);
        this.nodeEls[node.id] = g;

        const r = node.radius();
        const [cx, cy] = node.pos;
        const t = this.theme();

        const label = document.createElementNS(NS, "text");
        label.setAttribute("x", String(cx));
        label.setAttribute("y", String(cy + r + 12));
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("fill", node.size === NodeSize.BOSS ? t.labelBoss : t.labelFg);
        label.setAttribute("font-size", node.size === NodeSize.BOSS ? "9" : "8");
        label.setAttribute("font-weight", "bold");
        label.setAttribute("pointer-events", "none");
        label.textContent = node.id.length > 14 ? node.id.slice(0, 14) + "…" : node.id;
        this.gLabels.appendChild(label);
        if (!this.labelEls) this.labelEls = new WeakMap();
        this.labelEls.set(g, label);
    }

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

        g.appendChild(makeEl("circle", {
            cx, cy, r: r + 10,
            fill: "none",
            stroke: t.available,
            "stroke-width": 2,
            opacity: 0,
            "pointer-events": "none",
            class: "aura",
        }));

        g.dataset.id = node.id;
        g.style.cursor = "pointer";
        return g;
    }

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

    _linkPathD(link, tree) {
        const nA = tree.getNode(link.from);
        const nB = tree.getNode(link.to);
        if (!nA || !nB) return "";

        const pA = nA.pos;
        const pB = nB.pos;

        if (link.kind === "ring") {
            const ring = tree.getRing(link.ringId || "");
            if (ring && ring.shape === "circle") {
                const bend = Math.max(60, (ring.radius || 100) * 0.35);
                return arcPathOut(pA, pB, ring.center, bend);
            }
            return arcPath(pA, pB, 22, true);
        }

        if (link.kind === "exit_to_big") {
            const ring = tree.getRing(link.ringId || "");
            if (ring && ring.shape === "circle") {
                const bend = Math.max(60, (ring.radius || 100) * 0.15);
                return arcPathOut(pA, pB, ring.center, bend);
            }
            const cw = autoBendSign(pA, pB) > 0;
            return arcPath(pA, pB, 22, cw);
        }

        const cw = autoBendSign(pA, pB) > 0;
        return arcPath(pA, pB, 22, cw);
    }

    _refreshColors(tree, selected) {
        const t = this.theme();

        for (const node of tree.allNodes()) {
            const g = this.nodeEls[node.id];
            if (!g) continue;

            const st = tree.getStatus(node.id);
            const isBig = node.isBig();
            const opacity = st === NodeStatus.LOCKED ? (isBig ? "0.65" : "0.55") : "1";

            // opacity на группу НЕ ставим — иначе fill становится полупрозрачным
            // и связь под нодой просвечивает. Вместо этого — stroke-opacity и core/spark.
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
                main.setAttribute("stroke-opacity", opacity);
            }

            const core = g.querySelector(".core");
            if (core) core.setAttribute("opacity", opacity);
            const spark = g.querySelector(".spark");
            if (spark) spark.setAttribute("opacity", opacity === "1" ? "0.7" : opacity);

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
        }

        this.gEdges.querySelectorAll("path").forEach((l) => {
            const path = /** @type {SVGPathElement} */ (l);
            const kind = path.dataset.kind;
            const from = path.dataset.from;
            const to = path.dataset.to;
            const ringId = path.dataset.ring;

            if (kind === "ring") {
                const ring = tree.getRing(ringId || "");
                if (!ring) return;

                const aM = tree.getStatus(from || "") === NodeStatus.MASTERED;
                const bSt = tree.getStatus(to || "");
                const bM = bSt === NodeStatus.MASTERED;

                if (ring.big) {
                    if (aM && bM) {
                        path.setAttribute("stroke", t.linkDone);
                        path.setAttribute("opacity", "0.9");
                        path.setAttribute("stroke-width", "1.8");
                        path.removeAttribute("stroke-dasharray");
                    } else if (bM) {
                        path.setAttribute("stroke", t.linkMid);
                        path.setAttribute("opacity", "0.7");
                        path.setAttribute("stroke-width", "1.8");
                        path.removeAttribute("stroke-dasharray");
                    } else if (bSt === NodeStatus.AVAILABLE) {
                        path.setAttribute("stroke", t.linkTree);
                        path.setAttribute("opacity", "0.55");
                        path.setAttribute("stroke-width", "1.4");
                        path.removeAttribute("stroke-dasharray");
                    } else {
                        path.setAttribute("stroke", t.linkTree);
                        path.setAttribute("opacity", "0.55");
                        path.setAttribute("stroke-width", "1.4");
                        path.setAttribute("stroke-dasharray", "6 4");
                    }
                } else {
                    if (aM && bM) {
                        path.setAttribute("stroke", t.linkDone);
                        path.setAttribute("opacity", "0.9");
                        path.setAttribute("stroke-width", "1.8");
                        path.removeAttribute("stroke-dasharray");
                    } else if (aM || bM) {
                        path.setAttribute("stroke", t.linkMid);
                        path.setAttribute("opacity", "0.7");
                        path.setAttribute("stroke-width", "1.8");
                        path.removeAttribute("stroke-dasharray");
                    } else {
                        path.setAttribute("stroke", t.linkTree);
                        path.setAttribute("opacity", "0.55");
                        path.setAttribute("stroke-width", "1.4");
                        path.removeAttribute("stroke-dasharray");
                    }
                }
            } else if (kind === "exit_to_big") {
                const ring = tree.getRing(ringId || "");
                if (!ring) return;

                const allMastered = ring.small.length > 0 &&
                    ring.small.every(s => tree.getStatus(s) === NodeStatus.MASTERED);
                const bigMastered = !ring.big || tree.getStatus(ring.big) === NodeStatus.MASTERED;

                if (allMastered) {
                    path.setAttribute("stroke", t.linkMid);
                    path.setAttribute("opacity", "0.7");
                    path.setAttribute("stroke-width", "1.8");
                    path.removeAttribute("stroke-dasharray");
                } else {
                    path.setAttribute("stroke", t.linkIdle);
                    path.setAttribute("opacity", "0.4");
                    path.setAttribute("stroke-width", "1.2");
                    path.setAttribute("stroke-dasharray", "6 4");
                }

                if (bigMastered) {
                    path.setAttribute("stroke", t.linkDone);
                    path.setAttribute("opacity", "0.95");
                    path.setAttribute("stroke-width", "2");
                    path.removeAttribute("stroke-dasharray");
                }
            } else if (kind === "tree") {
                const aM = tree.getStatus(from || "") === NodeStatus.MASTERED;
                const bM = tree.getStatus(to || "") === NodeStatus.MASTERED;

                if (aM && bM) {
                    path.setAttribute("stroke", t.linkDone);
                    path.setAttribute("opacity", "0.9");
                    path.setAttribute("stroke-width", "1.6");
                    path.removeAttribute("stroke-dasharray");
                } else if (aM) {
                    path.setAttribute("stroke", t.linkMid);
                    path.setAttribute("opacity", "0.65");
                    path.setAttribute("stroke-width", "1.4");
                    path.removeAttribute("stroke-dasharray");
                } else {
                    path.setAttribute("stroke", t.linkIdle);
                    path.setAttribute("opacity", "0.35");
                    path.setAttribute("stroke-width", "1.2");
                    path.removeAttribute("stroke-dasharray");
                }
            }
        });
    }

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

            if (e.shiftKey) {
                if (this.selected.has(id)) this.selected.delete(id);
                else this.selected.add(id);
            } else {
                if (!(this.selected.has(id) && this.selected.size > 1)) {
                    this.selected.clear();
                    this.selected.add(id);
                }
            }
            if (this.onSelectionChange) this.onSelectionChange(new Set(this.selected));

            this.drag = {
                kind: "node",
                nodeId: id,
                start: { x: e.clientX, y: e.clientY },
                moved: false,
                shift: e.shiftKey,
            };
            return;
        }

        if (this.clickTimer) {
            clearTimeout(this.clickTimer);
            this.clickTimer = null;
        }

        if (e.shiftKey) {
            const sp = this._screenToSvg(e.clientX, e.clientY);
            this.drag = {
                kind: "select",
                startSvg: sp,
                currentSvg: sp,
                baseSelected: new Set(this.selected),
            };
            this.selRect.setAttribute("x", String(sp.x));
            this.selRect.setAttribute("y", String(sp.y));
            this.selRect.setAttribute("width", "0");
            this.selRect.setAttribute("height", "0");
            this.selRect.setAttribute("display", "block");
            return;
        }

        this.selected.clear();
        if (this.onSelectionChange) this.onSelectionChange(new Set());
        this.drag = {
            kind: "pan",
            start: { x: e.clientX, y: e.clientY },
            vbStart: { x: this.vb.x, y: this.vb.y },
        };
        this.wrap.classList.add("panning");
    }

    _onMouseMove(e) {
        if (!this.drag) return;

        if (this.drag.kind === "pan") {
            const rect = this.svg.getBoundingClientRect();
            const dx = (e.clientX - this.drag.start.x) * (this.vb.w / rect.width);
            const dy = (e.clientY - this.drag.start.y) * (this.vb.h / rect.height);
            this.pan(-dx, -dy);
            this.drag.start = { x: e.clientX, y: e.clientY };
            return;
        }

        if (this.drag.kind === "select") {
            this.drag.currentSvg = this._screenToSvg(e.clientX, e.clientY);
            /** @type {{ x: number, y: number }} */
            const s = this.drag.startSvg;
            /** @type {{ x: number, y: number }} */
            const c = this.drag.currentSvg;
            const x = Math.min(s.x, c.x);
            const y = Math.min(s.y, c.y);
            const w = Math.abs(s.x - c.x);
            const h = Math.abs(s.y - c.y);
            this.selRect.setAttribute("x", String(x));
            this.selRect.setAttribute("y", String(y));
            this.selRect.setAttribute("width", String(w));
            this.selRect.setAttribute("height", String(h));

            const sx1 = x, sy1 = y, sx2 = x + w, sy2 = y + h;
            const base = this.drag.baseSelected || new Set();
            for (const [id, g] of Object.entries(this.nodeEls)) {
                const bbox = g.getBBox();
                const cx = bbox.x + bbox.width / 2;
                const cy = bbox.y + bbox.height / 2;
                const hit = (cx >= sx1 && cx <= sx2 && cy >= sy1 && cy <= sy2);
                const on = hit || base.has(id);
                const ring = g.querySelector(".sel-ring");
                if (ring) {
                    ring.setAttribute("opacity", on ? "0.95" : "0");
                    ring.setAttribute("stroke-width", on ? "3.5" : "0");
                }
            }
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

            if (this.onNodeDrag) this.onNodeDrag(this.drag.nodeId, dxSvg, dySvg);
            this.drag.start = { x: e.clientX, y: e.clientY };
        }
    }

    _onMouseUp() {
        if (!this.drag) return;

        if (this.drag.kind === "pan") {
            this.wrap.classList.remove("panning");
            this.drag = null;
            return;
        }

        if (this.drag.kind === "select") {
            this.selRect.setAttribute("display", "none");
            /** @type {{ x: number, y: number }} */
            const s = this.drag.startSvg;
            /** @type {{ x: number, y: number }} */
            const c = this.drag.currentSvg;
            const sx1 = Math.min(s.x, c.x), sy1 = Math.min(s.y, c.y);
            const sx2 = Math.max(s.x, c.x), sy2 = Math.max(s.y, c.y);
            const picked = new Set(this.drag.baseSelected || []);
            for (const [id, g] of Object.entries(this.nodeEls)) {
                const bbox = g.getBBox();
                const cx = bbox.x + bbox.width / 2;
                const cy = bbox.y + bbox.height / 2;
                if (cx >= sx1 && cx <= sx2 && cy >= sy1 && cy <= sy2) picked.add(id);
            }
            this.selected = picked;
            if (this.onSelectionChange) this.onSelectionChange(new Set(this.selected));
            this.drag = null;
            return;
        }

        if (this.drag.kind === "node") {
            this.wrap.classList.remove("dragging-node");
            if (!this.drag.moved) {
                const id = this.drag.nodeId;
                if (this.dblClickPending) {
                    this.dblClickPending = false;
                } else if (!this.drag.shift) {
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

    _onDblClick(e) {
        const target = /** @type {Element} */ (e.target);
        const g = target.closest("[data-id]");
        if (!g) return;
        const id = /** @type {HTMLElement} */ (g).dataset.id;
        if (this.onNodeDblClick) this.onNodeDblClick(id);
    }

    _onWheel(e) {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.1 : 0.9;
        this.zoom(factor, e.clientX, e.clientY);
    }

    /**
     * @param {TouchEvent} e
     * @private
     */
    _onTouchStart(e) {
        if (e.touches.length === 2) {
            const [t1, t2] = e.touches;
            this.pinch = {
                dist: Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY),
                cx: (t1.clientX + t2.clientX) / 2,
                cy: (t1.clientY + t2.clientY) / 2,
            };
            this.touchPan = null;
            return;
        }
        if (e.touches.length === 1) {
            const t = e.touches[0];
            this.touchPan = { x: t.clientX, y: t.clientY, moved: false };
        }
    }

    /**
     * @param {TouchEvent} e
     * @private
     */
    _onTouchMove(e) {
        if (e.touches.length === 2 && this.pinch) {
            e.preventDefault();
            const [t1, t2] = e.touches;
            const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
            const factor = this.pinch.dist / dist;
            this.zoom(factor, this.pinch.cx, this.pinch.cy);
            this.pinch.dist = dist;
            this.pinch.cx = (t1.clientX + t2.clientX) / 2;
            this.pinch.cy = (t1.clientY + t2.clientY) / 2;
            return;
        }
        if (e.touches.length === 1 && this.touchPan) {
            e.preventDefault();
            const t = e.touches[0];
            const dx = t.clientX - this.touchPan.x;
            const dy = t.clientY - this.touchPan.y;
            if (!this.touchPan.moved && Math.hypot(dx, dy) < 6) return;
            this.touchPan.moved = true;
            const rect = this.svg.getBoundingClientRect();
            this.pan(-dx * (this.vb.w / rect.width), -dy * (this.vb.h / rect.height));
            this.touchPan.x = t.clientX;
            this.touchPan.y = t.clientY;
        }
    }

    /**
     * @param {TouchEvent} e
     * @private
     */
    _onTouchEnd(e) {
        if (e.touches.length < 2) this.pinch = null;

        if (e.touches.length === 0 && this.touchPan) {
            if (!this.touchPan.moved) {
                const t = e.changedTouches[0];
                const el = document.elementFromPoint(t.clientX, t.clientY);
                const g = el ? /** @type {Element} */ (el).closest("[data-id]") : null;
                if (g) {
                    const id = /** @type {HTMLElement} */ (g).dataset.id;
                    if (this.onNodeClick) this.onNodeClick(id);
                }
            }
            this.touchPan = null;
        }
    }

    /**
     * @param {Set<string>} selected
     */
    updateSelection(selected) {
        this.selected = selected;
        for (const [id, g] of Object.entries(this.nodeEls)) {
            const on = selected.has(id);
            const ring = g.querySelector(".sel-ring");
            if (ring) {
                ring.setAttribute("stroke", this.theme().selBorder);
                ring.setAttribute("opacity", on ? "0.95" : "0");
                ring.setAttribute("stroke-width", on ? "3.5" : "0");
            }
        }
    }
}