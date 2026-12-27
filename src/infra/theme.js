// @ts-check

/**
 * Читает CSS-переменную из :root / body.
 * @param {string} name
 * @param {string} [fallback]
 * @returns {string}
 */
function cssVar(name, fallback = "#000") {
  const v = getComputedStyle(document.body).getPropertyValue(name).trim();
  return v || fallback;
}

/**
 * Цвета темы.
 *
 * Возвращает объект с актуальными цветами (на момент вызова).
 * Вызывается каждый раз при отрисовке, поэтому при смене темы
 * цвета подхватываются автоматически.
 *
 * @returns {Object}
 */
export function getThemeColors() {
  return {
    nodeFill:        cssVar("--node-fill", "#0e0e1a"),
    nodeBigFill:     cssVar("--node-big-fill", "#1a1a2e"),
    linkIdle:        cssVar("--link-idle", "#3a3a3a"),
    linkTree:        cssVar("--link-tree", "#5a4a2a"),
    linkMid:         cssVar("--link-mid", "#b89b4a"),
    linkDone:        cssVar("--link-done", "#FFD700"),
    mastered:        cssVar("--st-mastered", "#6fdc8c"),
    available:       cssVar("--st-available", "#e5c15a"),
    locked:          cssVar("--st-locked", "#555"),
    labelFg:         cssVar("--label-fg", "#fff"),
    labelBoss:       cssVar("--label-boss", "#FFD700"),
    starDoneFill:    cssVar("--star-done-fill", "#0e3a1e"),
    starDoneStroke:  cssVar("--star-done-stroke", "#6fdc8c"),
    selBorder:       cssVar("--sel-border", "#e5c15a"),
  };
}