// @ts-check

/**
 * Чистые функции геометрии для SVG.
 * Никаких зависимостей от DOM, Node, Tree — только числа и массивы.
 */

/**
 * Определяет, в какую сторону изгибать дугу между A и B.
 * Используется для «естественного» изгиба связей.
 *
 * @param {[number, number]} A
 * @param {[number, number]} B
 * @returns {1 | -1}
 */
export function autoBendSign(A, B) {
    const dx = B[0] - A[0];
    const dy = B[1] - A[1];
    if (Math.abs(dx) > Math.abs(dy) * 0.25) return dx >= 0 ? 1 : -1;
    return dy >= 0 ? 1 : -1;
}

/**
 * Квадратичная кривая (дуга) между A и B с изгибом `bend`.
 *
 * @param {[number, number]} A — начало
 * @param {[number, number]} B — конец
 * @param {number} [bend] - величина изгиба (по умолчанию 22)
 * @param {boolean} [cw] - направление изгиба (по умолчанию true)
 * @returns {string} — SVG path d
 */
export function arcPath(A, B, bend = 22, cw = true) {
    const mx = (A[0] + B[0]) / 2;
    const my = (A[1] + B[1]) / 2;
    const dx = B[0] - A[0];
    const dy = B[1] - A[1];
    const L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L;
    const ny = dx / L;
    const sign = cw ? 1 : -1;
    const cx = mx + nx * bend * sign;
    const cy = my + ny * bend * sign;
    return `M ${A[0]} ${A[1]} Q ${cx} ${cy} ${B[0]} ${B[1]}`;
}

/**
 * Дуга, изогнутая «наружу» от центра кольца.
 * Используется для ring-связей и exit_to_big в круглых кольцах.
 *
 * @param {[number, number]} A
 * @param {[number, number]} B
 * @param {[number, number]} center — центр кольца
 * @param {number} [bend=22]
 * @returns {string}
 */
export function arcPathOut(A, B, center, bend = 22) {
    const mx = (A[0] + B[0]) / 2;
    const my = (A[1] + B[1]) / 2;
    const dx = B[0] - A[0];
    const dy = B[1] - A[1];
    const L = Math.hypot(dx, dy) || 1;
    let nx = -dy / L;
    let ny = dx / L;
    const vx = mx - center[0];
    const vy = my - center[1];
    if (nx * vx + ny * vy < 0) { nx = -nx; ny = -ny; }
    const cx = mx + nx * bend;
    const cy = my + ny * bend;
    return `M ${A[0]} ${A[1]} Q ${cx} ${cy} ${B[0]} ${B[1]}`;
}

/**
 * Сглаженный многоугольник (path d) по точкам.
 * Используется для отрисовки ромбов, шестиугольников, звёзд.
 *
 * @param {[number, number][]} pts
 * @param {number} [radius=10] - радиус скругления углов
 * @returns {string}
 */
export function smoothPolygonPath(pts, radius = 10) {
    const n = pts.length;
    if (n < 3) return "";
    let d = "";
    for (let i = 0; i < n; i++) {
        const prev = pts[(i - 1 + n) % n];
        const cur = pts[i];
        const next = pts[(i + 1) % n];

        const vx1 = prev[0] - cur[0], vy1 = prev[1] - cur[1];
        const vx2 = next[0] - cur[0], vy2 = next[1] - cur[1];
        const L1 = Math.hypot(vx1, vy1) || 1;
        const L2 = Math.hypot(vx2, vy2) || 1;
        const r1 = Math.min(radius, L1 * 0.45);
        const r2 = Math.min(radius, L2 * 0.45);

        const p1 = [cur[0] + vx1 / L1 * r1, cur[1] + vy1 / L1 * r1];
        const p2 = [cur[0] + vx2 / L2 * r2, cur[1] + vy2 / L2 * r2];

        if (i === 0) d += `M ${p1[0]} ${p1[1]} `;
        else d += `L ${p1[0]} ${p1[1]} `;
        d += `Q ${cur[0]} ${cur[1]} ${p2[0]} ${p2[1]} `;
    }
    d += "Z";
    return d;
}