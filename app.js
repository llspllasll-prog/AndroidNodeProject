/* ============================================================
   Programming Skill Tree — v53 (Supabase, empty start, NaN-safe)
   app.js
   ============================================================ */

/* ============================================================
   SUPABASE
   ============================================================ */
const SUPABASE_URL = "https://ohfjgeymogtkqzeaickg.supabase.co";
const SUPABASE_KEY = "sb_publishable_LXDilqVxTkldyws1Yu1EEQ_dpA-WSe1";

const supa = (window.supabase && window.supabase.createClient)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

let currentUser = null;
let isAdmin = false;

function cssVar(name, fallback = "#000") {
  const v = getComputedStyle(document.body).getPropertyValue(name).trim();
  return v || fallback;
}

const THEME = {
  nodeFill:       () => cssVar("--node-fill", "#0e0e1a"),
  nodeBigFill:    () => cssVar("--node-big-fill", "#1a1a2e"),
  linkIdle:       () => cssVar("--link-idle", "#3a3a3a"),
  linkTree:       () => cssVar("--link-tree", "#5a4a2a"),
  linkMid:        () => cssVar("--link-mid", "#b89b4a"),
  linkDone:       () => cssVar("--link-done", "#FFD700"),
  mastered:       () => cssVar("--st-mastered", "#6fdc8c"),
  available:      () => cssVar("--st-available", "#e5c15a"),
  locked:         () => cssVar("--st-locked", "#555"),
  labelFg:        () => cssVar("--label-fg", "#fff"),
  labelBoss:      () => cssVar("--label-boss", "#FFD700"),
  starDoneFill:   () => cssVar("--star-done-fill", "#0e3a1e"),
  starDoneStroke: () => cssVar("--star-done-stroke", "#6fdc8c"),
  selBorder:      () => cssVar("--sel-border", "#e5c15a"),
};

/* ============================================================
   МОДЕЛЬ — пустой старт: только ROOT
   ============================================================ */
const NODES = [];
const NODE_MAP = {};
const status = {};

function addNode(n) { NODES.push(n); NODE_MAP[n.id] = n; }

addNode({
  id:"ROOT", title:"Основы программирования", sub:"",
  task:"", skill:"",
  size:"boss", color:"#ffd700", terminal:false,
  parents:[], pos:[1200, 600]
});

const RINGS = [];

/* ============================================================
   ЛОКАЛЬНЫЕ КЛЮЧИ (fallback)
   ============================================================ */
const POS_KEY = "prog_tree_positions_v52";
const RINGS_KEY = "prog_tree_rings_v52";
const NODES_KEY = "prog_tree_nodes_v52";
const STATUS_KEY = "prog_tree_status_v52";

const INITIAL_POS = {};
NODES.forEach(n => { INITIAL_POS[n.id] = [...n.pos]; });

/* ============================================================
   AUTH
   ============================================================ */
async function initAuth() {
  if (!supa) { updateAuthUI(); return; }

  try {
    const { data } = await supa.auth.getUser();
    currentUser = data?.user || null;
  } catch(e) { currentUser = null; }

  if (!currentUser) {
    try {
      const { data, error } = await supa.auth.signInAnonymously();
      if (!error) currentUser = data?.user || null;
    } catch(e) {}
  }

  await refreshAdminFlag();
  await loadBalance();
  updateAuthUI();

  supa.auth.onAuthStateChange(async (_ev, session) => {
    currentUser = session?.user || null;
    await refreshAdminFlag();
    await loadBalance();
    updateAuthUI();
  });
}

async function refreshAdminFlag() {
  isAdmin = false;
  if (!supa || !currentUser) { updateAuthUI(); return; }

  try {
    const { data, error } = await supa.rpc("is_admin");
    if (!error && data === true) isAdmin = true;
  } catch(e) {}
  updateAuthUI();
}

function isGuest() {
  return !currentUser || currentUser.is_anonymous === true;
}

function updateAuthUI() {
  const st = document.getElementById("auth-status");
  const btnIn = document.getElementById("btn-login");
  const btnOut = document.getElementById("btn-logout");

  const guest = isGuest();
  const loggedIn = !!currentUser && !!currentUser.email;
  const isAnon = !!currentUser && currentUser.is_anonymous;

  if (st) {
    if (isAdmin) st.textContent = "вы вошли как " + (currentUser?.email || "admin");
    else if (loggedIn) st.textContent = "вы вошли как " + currentUser.email;
    else if (isAnon) st.textContent = "режим просмотра (гость)";
    else st.textContent = "не авторизован (гость)";
  }

  if (btnIn) btnIn.style.display = loggedIn ? "none" : "";
  if (btnOut) btnOut.style.display = loggedIn ? "" : "none";

  // Админ-кнопки — только админ
  const adminButtons = [
    "btn-add-node","btn-ring-new","btn-ring-del","btn-ring-big",
    "btn-ring-circle","btn-ring-custom","btn-reset-pos","btn-save-pos",
    "btn-export-pos","btn-import-pos","btn-students-progress"
  ];
  adminButtons.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = isAdmin ? "" : "none";
  });

  // Кнопки изменения прогресса — только админ
  ["btn-reset","btn-demo"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = isAdmin ? "" : "none";
  });

  // Баланс — только студенту (email, не админ, не гость)
  const bal = document.getElementById("balance");
  if (bal) bal.style.display = (loggedIn && !isAdmin) ? "" : "none";
}

document.getElementById("btn-login")?.addEventListener("click", async () => {
  if (!supa) { alert("Supabase не подключён"); return; }
  const email = (document.getElementById("auth-email").value || "").trim().toLowerCase();
  const pass = document.getElementById("auth-pass").value;
  if (!email || !pass) { alert("Введи email и пароль"); return; }
  const { data, error } = await supa.auth.signInWithPassword({ email, password: pass });
  if (error) { alert("Ошибка входа: " + error.message); return; }
  currentUser = data.user;
  await refreshAdminFlag();
  await loadBalance();
  updateAuthUI();
});

document.getElementById("btn-logout")?.addEventListener("click", async () => {
  if (!supa) return;
  await supa.auth.signOut();
  try { await supa.auth.signInAnonymously(); } catch(e) {}
  currentUser = null;
  await initAuth();
  updateAuthUI();
});

/* ============================================================
   ПОЗИЦИИ
   ============================================================ */
function savePositionsLocal() {
  const out = {};
  NODES.forEach(n => { out[n.id] = n.pos; });
  try { localStorage.setItem(POS_KEY, JSON.stringify(out)); } catch(e) {}
}

async function savePositions() {
  if (!supa) { savePositionsLocal(); return; }
  if (!isAdmin) return;
  const rows = NODES.map(n => ({ id: n.id, pos: n.pos }));
  if (rows.length === 0) return;
  try { await supa.from("nodes").upsert(rows); } catch(e) {}
}

(function loadInitialPositionsLocal() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(POS_KEY) || "{}"); } catch(e) { saved = {}; }
  NODES.forEach(n => {
    if (Array.isArray(saved[n.id]) && saved[n.id].length === 2) n.pos = [...saved[n.id]];
  });
})();

/* ============================================================
   КОЛЬЦА
   ============================================================ */
function saveRingsLocal() {
  const out = RINGS.map(r => ({
    id: r.id, center: r.center, radius: r.radius, small: r.small, big: r.big,
    exit: r.exit, bigParents: r.bigParents, terminal: r.terminal, shape: r.shape
  }));
  try { localStorage.setItem(RINGS_KEY, JSON.stringify(out)); } catch(e) {}
}

async function saveRings() {
  if (!supa) { saveRingsLocal(); return; }
  if (!isAdmin) return;
  const rows = RINGS.map(r => ({
    id: r.id,
    center: r.center,
    radius: r.radius,
    small: r.small,
    big: r.big,
    exit: r.exit,
    big_parents: r.bigParents,
    terminal: !!r.terminal,
    shape: r.shape
  }));
  if (rows.length === 0) return;
  try { await supa.from("rings").upsert(rows); } catch(e) {}
}

function loadRingsFromSaved(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return;
  RINGS.length = 0;
  arr.forEach(s => {
    if (!s || !s.id) return;
    RINGS.push({
      id: s.id,
      center: Array.isArray(s.center) && s.center.length === 2 ? [...s.center] : [0,0],
      radius: typeof s.radius === "number" && s.radius > 0 ? s.radius : Number(s.radius) || 100,
      small: Array.isArray(s.small) ? s.small.slice() : [],
      big: s.big || null,
      exit: s.exit || null,
      bigParents: Array.isArray(s.bigParents) ? s.bigParents.slice()
        : (Array.isArray(s.big_parents) ? s.big_parents.slice() : []),
      terminal: !!s.terminal,
      shape: (s.shape === "circle" || s.shape === "custom") ? s.shape : "custom"
    });
  });
  RINGS.forEach(r => {
    r.small = r.small.filter(id => NODE_MAP[id]);
    if (r.big && !NODE_MAP[r.big]) r.big = null;
    if (r.exit && !r.small.includes(r.exit)) r.exit = r.small[0] || null;
    if (!r.big) {
      const boss = r.small.find(id => NODE_MAP[id]?.size === "boss");
      if (boss) r.big = boss;
    }
    if (r.big) {
      const bigNode = NODE_MAP[r.big];
      if (bigNode) {
        bigNode.parents = bigNode.parents || [];
        r.small.forEach(s => { if (s !== r.big && !bigNode.parents.includes(s)) bigNode.parents.push(s); });
      }
    }
    r.bigParents = r.small.filter(s => s !== r.big);
    if (!r.exit) r.exit = r.small[0] || null;
  });
}

async function loadRings() {
  if (!supa) {
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(RINGS_KEY) || "[]"); } catch(e) { saved = []; }
    loadRingsFromSaved(saved);
    return;
  }
  try {
    const { data, error } = await supa.from("rings").select("*");
    if (error) { console.error("loadRings:", error.message); return; }
    if (data && data.length > 0) loadRingsFromSaved(data);
  } catch(e) { console.error(e); }
}

/* ============================================================
   СТАТУС (прогресс)
   ============================================================ */
async function saveStatus() {
  if (!supa || !currentUser || isGuest()) { saveStatusLocal(); return; }
  const masteredIds = NODES.filter(n => status[n.id] === "mastered").map(n => n.id);
  try {
    await supa.from("progress").delete().eq("user_id", currentUser.id);
    if (masteredIds.length > 0) {
      const rows = masteredIds.map(id => ({ user_id: currentUser.id, node_id: id }));
      await supa.from("progress").insert(rows);
    }
  } catch(e) { console.error(e); }
  saveStatusLocal();
}

function saveStatusLocal() {
  const out = [];
  NODES.forEach(n => { if (status[n.id] === "mastered") out.push(n.id); });
  try { localStorage.setItem(STATUS_KEY, JSON.stringify(out)); } catch(e) {}
}

async function loadStatus() {
  NODES.forEach(n => { status[n.id] = "locked"; });

  if (supa && currentUser && !isGuest()) {
    try {
      const { data, error } = await supa.from("progress").select("node_id").eq("user_id", currentUser.id);
      if (!error && data) {
        data.forEach(r => { if (NODE_MAP[r.node_id]) status[r.node_id] = "mastered"; });
      }
    } catch(e) {}
  } else {
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(STATUS_KEY) || "[]"); } catch(e) { saved = []; }
    if (Array.isArray(saved)) {
      saved.forEach(id => { if (NODE_MAP[id]) status[id] = "mastered"; });
    }
  }
  if (NODE_MAP["ROOT"]) status["ROOT"] = "mastered";
}

let myBalance = 0;

async function loadBalance() {
  if (!supa || !currentUser || isGuest()) { myBalance = 0; updateBalanceUI(); return; }
  try {
    const { data } = await supa
      .from("profile_balance")
      .select("balance")
      .eq("user_id", currentUser.id)
      .maybeSingle();
    myBalance = (data && Number(data.balance)) || 0;
  } catch(e) { myBalance = 0; }
  updateBalanceUI();
}

function updateBalanceUI() {
  const el = document.getElementById("balance");
  if (el) el.textContent = "Очки: " + myBalance;
}

/* ============================================================
   НОДЫ (структура)
   ============================================================ */
function saveNodesLocal() {
  const out = NODES.map(n => ({
    id: n.id, title: n.title, sub: n.sub, task: n.task,
    attachment: n.attachment || null, skill: n.skill,
    size: n.size, color: n.color, terminal: !!n.terminal,
    parents: (n.parents || []).slice(), pos: n.pos
  }));
  try { localStorage.setItem(NODES_KEY, JSON.stringify(out)); } catch(e) {}
}

async function saveNodes() {
  if (!supa) { saveNodesLocal(); return; }
  if (!isAdmin) return;
  const rows = NODES.map(n => ({
    id: n.id,
    title: n.title || "",
    sub: n.sub || "",
    task: n.task || "",
    skill: n.skill || "",
    attachment: n.attachment || null,
    size: n.size || "small",
    color: n.color || "#ffd700",
    terminal: !!n.terminal,
    parents: n.parents || [],
    pos: n.pos || [1200, 1200]
  }));
  if (rows.length === 0) return;
  try {
    const { error } = await supa.from("nodes").upsert(rows);
    if (error) console.error("saveNodes:", error.message);
  } catch(e) { console.error(e); }
}

function loadNodesFromSaved(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return;
  NODES.length = 0;
  Object.keys(NODE_MAP).forEach(k => delete NODE_MAP[k]);
  Object.keys(status).forEach(k => delete status[k]);

  arr.forEach(n => {
    if (!n || !n.id) return;
    let p = [1200, 1200];
    if (Array.isArray(n.pos) && n.pos.length === 2 &&
        typeof n.pos[0] === "number" && typeof n.pos[1] === "number" &&
        isFinite(n.pos[0]) && isFinite(n.pos[1])) {
      p = [n.pos[0], n.pos[1]];
    }
    addNode({
      id: n.id,
      title: n.title || n.id,
      sub: n.sub || "",
      task: n.task || "",
      attachment: n.attachment || null,
      skill: n.skill || "",
      size: n.size || "small",
      color: n.color || "#ffd700",
      terminal: !!n.terminal,
      parents: Array.isArray(n.parents) ? n.parents.slice() : [],
      pos: p
    });
    status[n.id] = (n.id === "ROOT") ? "mastered" : "locked";
  });
}

async function loadNodes() {
  if (!supa) {
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(NODES_KEY) || "[]"); } catch(e) { saved = []; }
    loadNodesFromSaved(saved);
    return;
  }
  try {
    const { data, error } = await supa.from("nodes").select("*");
    if (error) { console.error("loadNodes:", error.message); return; }
    if (data && data.length > 0) loadNodesFromSaved(data);
  } catch(e) { console.error(e); }
}

/* ============================================================
   СВЯЗИ
   ============================================================ */
let LINKS = [];
function buildLinks() {
  LINKS = [];
  const nodeToRing = {};
  RINGS.forEach(r => r.small.forEach(s => { nodeToRing[s] = r.id; }));
  const ringBigs = new Set();
  RINGS.forEach(r => { if (r.big) ringBigs.add(r.big); });

  NODES.forEach(n => {
    (n.parents || []).forEach(p => {
      if (!NODE_MAP[p]) return;
      const ringN = nodeToRing[n.id];
      const ringP = nodeToRing[p];
      if (ringN && ringP && ringN === ringP) return;
      if (ringBigs.has(n.id)) return;
      LINKS.push({ id:`L_${p}_${n.id}`, from:p, to:n.id, kind:"tree", style:"curved" });
    });
  });

  RINGS.forEach(ring => {
    for (let i=0; i<ring.small.length; i++) {
      const a = ring.small[i];
      const b = ring.small[(i+1) % ring.small.length];
      LINKS.push({
        id:`R_${ring.id}_${a}_${b}`, from:a, to:b,
        kind:"ring", ring_id:ring.id,
        is_closing: (i === ring.small.length - 1)
      });
    }

    const bigNode = ring.big ? NODE_MAP[ring.big] : null;
    if (bigNode && ring.small.length > 0) {
      let ex = ring.exit;
      const parentsBig = bigNode.parents || [];
      if (!ex || !ring.small.includes(ex) || !parentsBig.includes(ex)) {
        ex = ring.small.find(s => parentsBig.includes(s)) || ring.small[0];
        ring.exit = ex;
      }
      LINKS.push({
        id:`L_${ring.id}_exit_to_big`, from:ex, to:ring.big,
        kind:"exit_to_big", ring_id:ring.id, style:"curved"
      });
    }
  });
}

/* ============================================================
   СТАТУСЫ (логика)
   ============================================================ */
function descendantsOf(id) {
  const out = [];
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop();
    NODES.forEach(n => {
      if ((n.parents || []).includes(cur) && !out.includes(n.id) && n.id !== id) {
        out.push(n.id);
        stack.push(n.id);
      }
    });
  }
  return out;
}

function hasMasteredDescendant(id) {
  return descendantsOf(id).some(d => status[d] === "mastered");
}

function childrenOf(id) { return descendantsOf(id); }
function hasAnyDescendant(id) { return childrenOf(id).length > 0; }

function hubAvailable(hubId) {
  const rings = RINGS.filter(r => r.big === hubId);
  if (rings.length === 0) {
    const n = NODE_MAP[hubId];
    return (n.parents || []).every(p => status[p] === "mastered");
  }
  const all = new Set();
  rings.forEach(r => r.small.forEach(s => all.add(s)));
  return [...all].every(id => status[id] === "mastered");
}

function canTake(id) {
  const n = NODE_MAP[id];
  if (!n) return false;
  const rings = RINGS.filter(r => r.big === id);
  if (rings.length > 0) return hubAvailable(id);
  return (n.parents || []).every(p => status[p] === "mastered");
}

function canUnlearn(id) { return !hasMasteredDescendant(id); }

function enforceConsistency() {
  let changed = true;
  let guard = 0;
  while (changed && guard < 50) {
    changed = false;
    NODES.forEach(n => {
      if (n.id === "ROOT") return;
      if (status[n.id] !== "mastered") return;
      if (!canTake(n.id)) {
        status[n.id] = "locked";
        changed = true;
      }
    });
    guard++;
  }
}

/* ============================================================
   SVG
   ============================================================ */
const svg = document.getElementById("tree");
const NS = "http://www.w3.org/2000/svg";

const defs = document.createElementNS(NS, "defs");
defs.innerHTML = `<filter id="selGlow">
  <feGaussianBlur stdDeviation="6" result="b"/>
  <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>`;
svg.appendChild(defs);

const gSelection = document.createElementNS(NS, "g");
svg.appendChild(gSelection);

const selRect = document.createElementNS(NS, "rect");
selRect.setAttribute("fill", "rgba(229,193,90,0.08)");
selRect.setAttribute("stroke", "var(--sel-border, #e5c15a)");
selRect.setAttribute("stroke-width", "1.5");
selRect.setAttribute("stroke-dasharray", "6 4");
selRect.setAttribute("pointer-events", "none");
selRect.setAttribute("display", "none");
gSelection.appendChild(selRect);

const gEdges  = document.createElementNS(NS,"g");
const gNodes  = document.createElementNS(NS,"g");
const gLabels = document.createElementNS(NS,"g");
svg.append(gEdges, gNodes, gLabels);

const W = 2600, H = 2700;
svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

function el(tag, attrs={}) {
  const e = document.createElementNS(NS, tag);
  for (const [k,v] of Object.entries(attrs)) e.setAttribute(k,v);
  return e;
}

function nodeRadius(n) {
  if (!n) return 14;
  switch (n.size) {
    case "boss":  return 44;
    case "fork":  return 34;
    case "skill": return 18;
    default:      return 14;
  }
}

function safePos(n) {
  if (!n) return null;
  if (!Array.isArray(n.pos) || n.pos.length !== 2) return null;
  const x = Number(n.pos[0]), y = Number(n.pos[1]);
  if (!isFinite(x) || !isFinite(y)) return null;
  return [x, y];
}

function autoBendSign(A, B) {
  const dx = B[0] - A[0], dy = B[1] - A[1];
  if (Math.abs(dx) > Math.abs(dy) * 0.25) return dx >= 0 ? 1 : -1;
  return dy >= 0 ? 1 : -1;
}

function arcPath(A, B, bend = 22, cw = true) {
  const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
  const dx = B[0] - A[0], dy = B[1] - A[1];
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  const sign = cw ? 1 : -1;
  const cx = mx + nx * bend * sign;
  const cy = my + ny * bend * sign;
  return `M ${A[0]} ${A[1]} Q ${cx} ${cy} ${B[0]} ${B[1]}`;
}

function arcPathOut(A, B, center, bend = 22) {
  const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
  const dx = B[0] - A[0], dy = B[1] - A[1];
  const L = Math.hypot(dx, dy) || 1;
  let nx = -dy / L, ny = dx / L;
  const vx = mx - center[0], vy = my - center[1];
  if (nx * vx + ny * vy < 0) { nx = -nx; ny = -ny; }
  const cx = mx + nx * bend;
  const cy = my + ny * bend;
  return `M ${A[0]} ${A[1]} Q ${cx} ${cy} ${B[0]} ${B[1]}`;
}

const linkEls = {};

function linkPathD(link) {
  const nA = NODE_MAP[link.from], nB = NODE_MAP[link.to];
  const pA = safePos(nA), pB = safePos(nB);
  if (!pA || !pB) return "";

  if (link.kind === "ring") {
    const ring = RINGS.find(r => r.id === link.ring_id);
    if (ring && ring.shape === "circle") {
      const bend = Math.max(18, (ring.radius || 100) * 0.35);
      return arcPathOut(pA, pB, ring.center, bend);
    }
    return arcPath(pA, pB, 22, true);
  }

  if (link.kind === "exit_to_big") {
    const ring = RINGS.find(r => r.id === link.ring_id);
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

function drawLink(link) {
  const nA = NODE_MAP[link.from], nB = NODE_MAP[link.to];
  if (!nA || !nB) return;

  const node = document.createElementNS(NS, "path");
  node.setAttribute("d", linkPathD(link));
  node.setAttribute("fill", "none");
  node.setAttribute("stroke", THEME.linkTree());
  node.setAttribute("stroke-width", 1.2);
  node.setAttribute("opacity", 0.65);
  node.setAttribute("stroke-linejoin", "round");
  node.setAttribute("stroke-linecap", "round");
  node.dataset.from = link.from;
  node.dataset.to = link.to;
  node.dataset.kind = link.kind;
  node.dataset.ring = link.ring_id || "";
  node.dataset.closing = link.is_closing ? "1" : "0";
  node.dataset.linkId = link.id;

  gEdges.appendChild(node);
  linkEls[link.id] = node;
}

function drawAllLinks() {
  gEdges.innerHTML = "";
  Object.keys(linkEls).forEach(k => delete linkEls[k]);
  LINKS.forEach(drawLink);
}

function updateLink(link) {
  const node = linkEls[link.id];
  if (!node) return;
  const d = linkPathD(link);
  if (d) node.setAttribute("d", d);
}

function rebuildAndDrawLinks() {
  buildLinks();
  drawAllLinks();
  refresh();
}

function smoothPolygonPath(pts, radius = 10) {
  const n = pts.length;
  if (n < 3) return "";
  let d = "";
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur  = pts[i];
    const next = pts[(i + 1) % n];

    const vx1 = prev[0] - cur[0], vy1 = prev[1] - cur[1];
    const vx2 = next[0] - cur[0], vy2 = next[1] - cur[1];
    const L1 = Math.hypot(vx1, vy1) || 1;
    const L2 = Math.hypot(vx2, vy2) || 1;
    const r1 = Math.min(radius, L1 * 0.45);
    const r2 = Math.min(radius, L2 * 0.45);

    const p1 = [cur[0] + vx1/L1 * r1, cur[1] + vy1/L1 * r1];
    const p2 = [cur[0] + vx2/L2 * r2, cur[1] + vy2/L2 * r2];

    if (i === 0) d += `M ${p1[0]} ${p1[1]} `;
    else d += `L ${p1[0]} ${p1[1]} `;
    d += `Q ${cur[0]} ${cur[1]} ${p2[0]} ${p2[1]} `;
  }
  d += "Z";
  return d;
}

/* ============================================================
   УЗЛЫ
   ============================================================ */
const nodeEls = {};
function shapeFor(n) {
  if (!n) return el("g", {});
  const pos = safePos(n);
  if (!pos) {
    console.warn("shapeFor: bad pos for", n.id, n.pos);
    return el("g", {});
  }
  const r = nodeRadius(n);
  const [cx, cy] = pos;
  const g = el("g", {});

  if (n.size === "small") {
    g.appendChild(el("circle", {
      cx, cy, r,
      fill: THEME.nodeFill(),
      stroke: n.color,
      "stroke-width": 1.2,
      "stroke-linejoin": "round",
      class: "outer"
    }));
    g.appendChild(el("circle", { cx, cy, r: r*0.45, fill: n.color, opacity: 0.9, class: "core" }));
    g.appendChild(el("circle", { cx: cx - r*0.25, cy: cy - r*0.25, r: r*0.15, fill: "#fff", opacity: 0.7, class: "spark" }));

  } else if (n.size === "skill") {
    const pts = [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]];
    g.appendChild(el("path", {
      d: smoothPolygonPath(pts, 4),
      fill: THEME.nodeFill(),
      stroke: n.color,
      "stroke-width": 1.8,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
      class: "shape"
    }));
    const ir = r * 0.42;
    const ipts = [[cx, cy - ir], [cx + ir, cy], [cx, cy + ir], [cx - ir, cy]];
    g.appendChild(el("path", {
      d: smoothPolygonPath(ipts, 3),
      fill: n.color,
      opacity: 0.9,
      class: "core"
    }));

  } else if (n.size === "fork") {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 3 * i - Math.PI / 2;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    g.appendChild(el("path", {
      d: smoothPolygonPath(pts, 6),
      fill: THEME.nodeFill(),
      stroke: n.color,
      "stroke-width": 2,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
      class: "shape"
    }));
    g.appendChild(el("circle", {
      cx, cy, r: r * 0.32,
      fill: n.color,
      opacity: 0.9,
      class: "core"
    }));

  } else {
    const glow = el("circle", { cx, cy, r: r*1.5, fill: n.color, opacity: 0.0, class: "glow" });
    g.appendChild(glow);

    const pts = [];
    for (let i = 0; i < 16; i++) {
      const rad = i % 2 === 0 ? r : r * 0.55;
      const a = Math.PI * i / 8 - Math.PI / 2;
      pts.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)]);
    }
    g.appendChild(el("path", {
      d: smoothPolygonPath(pts, 6),
      fill: THEME.nodeBigFill(),
      stroke: n.color,
      "stroke-width": 2,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
      class: "star"
    }));
  }

  const selRing = el("circle", {
    cx, cy, r: r + 6,
    fill: "none",
    stroke: THEME.selBorder(),
    "stroke-width": 3,
    "stroke-dasharray": "6 4",
    opacity: 0,
    "pointer-events": "none",
    class: "sel-ring"
  });
  g.appendChild(selRing);

  g.dataset.id = n.id;
  g.style.cursor = "pointer";
  return g;
}

function createNodeVisual(n) {
  if (!n || !n.id) return;
  if (!safePos(n)) n.pos = [1200, 1200];
  const s = shapeFor(n);
  gNodes.appendChild(s);
  nodeEls[n.id] = s;
  const r = nodeRadius(n);
  const [cx, cy] = safePos(n) || [1200, 1200];
  const label = el("text", {
    x: cx,
    y: cy + r + 12,
    "text-anchor": "middle",
    fill: n.size === "boss" ? THEME.labelBoss() : THEME.labelFg(),
    "font-size": n.size === "boss" ? 9 : 8,
    "font-weight": "bold",
    "pointer-events": "none"
  });
  label.textContent = n.id.length > 14 ? n.id.slice(0,14) + "…" : n.id;
  gLabels.appendChild(label);
  s._label = label;
}

function updateNodeVisual(id) {
  const n = NODE_MAP[id];
  const g = nodeEls[id];
  if (!n || !g) return;
  const pos = safePos(n);
  if (!pos) {
    n.pos = [1200, 1200];
    return updateNodeVisual(id);
  }
  const [cx, cy] = pos;
  const r = nodeRadius(n);

  if (n.size === "small") {
    const outer = g.querySelector(".outer");
    const core  = g.querySelector(".core");
    const spark = g.querySelector(".spark");
    if (outer) {
      outer.setAttribute("cx", cx);
      outer.setAttribute("cy", cy);
      outer.setAttribute("fill", THEME.nodeFill());
      outer.setAttribute("stroke", n.color);
    }
    if (core) { core.setAttribute("cx", cx); core.setAttribute("cy", cy); core.setAttribute("fill", n.color); }
    if (spark) { spark.setAttribute("cx", cx - r*0.25); spark.setAttribute("cy", cy - r*0.25); }

  } else if (n.size === "skill") {
    const shape = g.querySelector(".shape");
    if (shape) {
      const pts = [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]];
      shape.setAttribute("d", smoothPolygonPath(pts, 4));
      shape.setAttribute("fill", THEME.nodeFill());
      shape.setAttribute("stroke", n.color);
    }
    const core = g.querySelector(".core");
    if (core) {
      const ir = r * 0.42;
      const ipts = [[cx, cy - ir], [cx + ir, cy], [cx, cy + ir], [cx - ir, cy]];
      core.setAttribute("d", smoothPolygonPath(ipts, 3));
      core.setAttribute("fill", n.color);
    }

  } else if (n.size === "fork") {
    const shape = g.querySelector(".shape");
    if (shape) {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 3 * i - Math.PI / 2;
        pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
      shape.setAttribute("d", smoothPolygonPath(pts, 6));
      shape.setAttribute("fill", THEME.nodeFill());
      shape.setAttribute("stroke", n.color);
    }
    const core = g.querySelector(".core");
    if (core) {
      core.setAttribute("cx", cx);
      core.setAttribute("cy", cy);
      core.setAttribute("r", r * 0.32);
      core.setAttribute("fill", n.color);
    }

  } else {
    const star = g.querySelector(".star");
    if (star) {
      const pts = [];
      for (let i = 0; i < 16; i++) {
        const rad = i % 2 === 0 ? r : r * 0.55;
        const a = Math.PI * i / 8 - Math.PI / 2;
        pts.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)]);
      }
      star.setAttribute("d", smoothPolygonPath(pts, 6));
      star.setAttribute("fill", THEME.nodeBigFill());
      star.setAttribute("stroke", n.color);
    }
    const glow = g.querySelector(".glow");
    if (glow) { glow.setAttribute("cx", cx); glow.setAttribute("cy", cy); glow.setAttribute("fill", n.color); }
  }

  const selRing = g.querySelector(".sel-ring");
  if (selRing) {
    selRing.setAttribute("cx", cx);
    selRing.setAttribute("cy", cy);
    selRing.setAttribute("r", r + 6);
    selRing.setAttribute("stroke", THEME.selBorder());
  }

  const lbl = g._label;
  if (lbl) {
    lbl.setAttribute("x", cx);
    lbl.setAttribute("y", cy + nodeRadius(n) + 12);
    lbl.setAttribute("fill", n.size === "boss" ? THEME.labelBoss() : THEME.labelFg());
  }
}

function updateLinksFor(id) {
  LINKS.forEach(link => {
    if (link.from === id || link.to === id) updateLink(link);
  });
}

/* ============================================================
   СТАТУСЫ (визуал)
   ============================================================ */
function refresh() {
  enforceConsistency();

  NODES.forEach(n => {
    if (n.id === "ROOT") return;
    if (status[n.id] === "mastered") return;
    status[n.id] = canTake(n.id) ? "available" : "locked";
  });

  NODES.forEach(n => {
    const g = nodeEls[n.id];
    if (!g) return;
    const st = status[n.id];
    const isBig = (n.size === "boss" || n.size === "fork");

    g.setAttribute("opacity", st === "locked" ? (isBig ? 0.65 : 0.55) : 1);

    const main = g.querySelector(".outer, .shape, .star");
    if (main) {
      if (st === "mastered") {
        main.setAttribute("stroke", THEME.mastered());
        main.setAttribute("stroke-width", 2.4);
        main.removeAttribute("stroke-dasharray");
        if (n.size === "boss") main.setAttribute("fill", THEME.starDoneFill());
      } else if (st === "available") {
        main.setAttribute("stroke", THEME.available());
        main.setAttribute("stroke-width", 2);
        main.setAttribute("stroke-dasharray", "4 2");
      } else {
        main.setAttribute("stroke", n.color);
        main.setAttribute("stroke-width", n.size === "small" ? 1.4 : 1.6);
        main.removeAttribute("stroke-dasharray");
      }
    }

    if (n.size === "boss") {
      const glow = g.querySelector(".glow");
      if (glow) glow.setAttribute("opacity", st === "mastered" ? 0.15 : 0);
    }

    const lbl = g._label;
    if (lbl) {
      lbl.setAttribute("fill", n.size === "boss" ? THEME.labelBoss() : THEME.labelFg());
    }

    const selRing = g.querySelector(".sel-ring");
    if (selRing) {
      selRing.setAttribute("stroke", THEME.selBorder());
      selRing.setAttribute("opacity", selected.has(n.id) ? 0.95 : 0);
      selRing.setAttribute("stroke-width", selected.has(n.id) ? 3.5 : 0);
    }
    if (selected.has(n.id)) g.setAttribute("filter", "url(#selGlow)");
    else g.removeAttribute("filter");
  });

  gEdges.querySelectorAll("line, path").forEach(l => {
    const kind = l.dataset.kind;
    const from = l.dataset.from, to = l.dataset.to;
    const ringId = l.dataset.ring;
    const closing = l.dataset.closing === "1";

    if (kind === "ring") {
      const ring = RINGS.find(r => r.id === ringId);
      if (!ring) return;
      const allMastered = ring.small.every(s => status[s] === "mastered");
      const aM = status[from] === "mastered";
      const bM = status[to] === "mastered";
      if (closing) {
        if (allMastered) {
          l.setAttribute("stroke", THEME.linkDone());
          l.setAttribute("opacity", 0.95);
          l.setAttribute("stroke-width", 2.2);
          l.removeAttribute("stroke-dasharray");
        } else {
          l.setAttribute("stroke", THEME.linkIdle());
          l.setAttribute("opacity", 0.45);
          l.setAttribute("stroke-dasharray", "6 4");
        }
      } else {
        if (aM && bM) {
          l.setAttribute("stroke", THEME.linkDone());
          l.setAttribute("opacity", 0.9);
          l.setAttribute("stroke-width", 1.8);
        } else if (aM || bM) {
          l.setAttribute("stroke", THEME.linkMid());
          l.setAttribute("opacity", 0.7);
        } else {
          l.setAttribute("stroke", THEME.linkTree());
          l.setAttribute("opacity", 0.55);
        }
      }
    } else if (kind === "exit_to_big") {
      const ring = RINGS.find(r => r.id === ringId);
      if (!ring) return;
      const allMastered = ring.bigParents.every(s => status[s] === "mastered");
      if (allMastered) {
        l.setAttribute("stroke", THEME.linkDone());
        l.setAttribute("opacity", 0.95);
        l.setAttribute("stroke-width", 2);
        l.removeAttribute("stroke-dasharray");
      } else {
        l.setAttribute("stroke", THEME.linkIdle());
        l.setAttribute("opacity", 0.4);
        l.setAttribute("stroke-dasharray", "6 4");
      }
    } else if (kind === "tree") {
      if (status[from] === "mastered" && status[to] === "mastered") {
        l.setAttribute("stroke", THEME.linkDone());
        l.setAttribute("opacity", 0.9);
        l.setAttribute("stroke-width", 1.6);
      } else if (status[from] === "mastered") {
        l.setAttribute("stroke", THEME.linkMid());
        l.setAttribute("opacity", 0.65);
      } else {
        l.setAttribute("stroke", THEME.linkIdle());
        l.setAttribute("opacity", 0.35);
      }
    }
  });
}

/* ============================================================
   ТУЛТИП
   ============================================================ */
const tooltip = document.getElementById("tooltip");
function showTooltip(id, evt) {
  const n = NODE_MAP[id];
  if (!n) return;
  const st = status[id];
  const sizeName =
    n.size === "boss" ? "Хаб / большая (подтверждаемая)" :
    n.size === "fork" ? "Развилка" :
    n.size === "skill" ? "Навык" :
    "Шаг";

  const att = n.attachment;
  let attHtml = "";
  if (att && att.path) {
    const href = escapeHtml(att.path);
    const name = escapeHtml(att.name || att.path);
    if (att.type === "image" || isImagePath(att.path)) {
      attHtml = `
        <div class="tt-attach">
          <img src="${href}" alt="" style="max-width:180px;max-height:100px;border-radius:4px;margin-top:6px;display:block;">
          <a href="${href}" target="_blank" rel="noopener" class="tt-link">🖼 Открыть</a>
        </div>`;
    } else if (/^https?:\/\//i.test(att.path)) {
      attHtml = `
        <div class="tt-attach">
          <a href="${href}" target="_blank" rel="noopener" class="tt-link">🔗 Открыть: ${name}</a>
        </div>`;
    } else {
      attHtml = `
        <div class="tt-attach">
          <a href="${href}" download class="tt-link">📎 Скачать: ${name}</a>
        </div>`;
    }
  }

  let statusText;
  if (st === "mastered") statusText = "✔ Пройдено";
  else if (st === "available") {
    if (isGuest()) statusText = "Доступно (кликните, чтобы подтвердить)";
    else if (isAdmin) statusText = "Доступно (кликните, чтобы подтвердить)";
    else statusText = "Доступно (открыть за 1 очко)";
  } else statusText = "Не выбрано";

  tooltip.innerHTML = `
    <div class="tt-title">${escapeHtml(n.title)}</div>
    <div class="tt-sub">${escapeHtml(n.sub)} · ${sizeName}${n.terminal ? " · конец ветки" : ""}</div>
    <div class="tt-task">Задание: ${escapeHtml(n.task)}</div>
    <div class="tt-skill">Навык: ${escapeHtml(n.skill)}</div>
    ${attHtml}
    <div class="tt-status ${st}">${statusText}</div>
  `;
  tooltip.classList.add("visible");
  tooltip.style.left = (evt.clientX + 16) + "px";
  tooltip.style.top  = (evt.clientY + 16) + "px";
}
function hideTooltip() { tooltip.classList.remove("visible"); }
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function isImagePath(p) {
  return /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(p || "");
}

/* ============================================================
   ПЕРЕТАСКИВАНИЕ / ВЫДЕЛЕНИЕ / ПАНОРАМА
   ============================================================ */
const wrap = document.getElementById("wrap");
let vb = { x:0, y:0, w:W, h:H };
function applyVB() { svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`); }
applyVB();

function screenToSvg(clientX, clientY) {
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return { x: vb.x, y: vb.y };
  const p = pt.matrixTransform(ctm.inverse());
  return { x: p.x, y: p.y };
}

const selected = new Set();
let drag = null;
let clickTimer = null;
let pendingClickId = null;
let dblClickPending = false;

function cancelPendingToggle() {
  if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; }
  pendingClickId = null;
}

function doToggle(id) {
  // ГОСТЬ — свободно отмечает (локально)
  if (isGuest()) {
    if (status[id] === "mastered") {
      if (!canUnlearn(id)) {
        const deps = descendantsOf(id).filter(d => status[d] === "mastered");
        alert("Нельзя снять «" + id + "». Сначала снимите дочерние: " + deps.slice(0,5).join(", ") + (deps.length > 5 ? "…" : ""));
        return;
      }
      status[id] = "locked";
    } else if (status[id] === "available") {
      status[id] = "mastered";
    } else if (status[id] === "locked") {
      alert("Сначала пройди предпосылки.");
      return;
    }
    refresh();
    saveStatusLocal(); // локально, без БД
    return;
  }

  // АДМИН
  if (isAdmin) {
    if (status[id] === "mastered") {
      if (!canUnlearn(id)) {
        const deps = descendantsOf(id).filter(d => status[d] === "mastered");
        alert("Нельзя снять «" + id + "». Сначала снимите дочерние: " + deps.slice(0,5).join(", ") + (deps.length > 5 ? "…" : ""));
      } else {
        status[id] = "locked";
        refresh();
        saveStatus();
      }
    } else if (status[id] === "available") {
      status[id] = "mastered";
      refresh();
      saveStatus();
    }
    return;
  }

  // СТУДЕНТ — как было
  if (status[id] === "locked") {
    alert("Сначала пройди предпосылки.");
    return;
  }
  if (status[id] === "available") {
    if (myBalance < 1) {
      alert("Нет очков. Сдай задание — после проверки админ начислит очко.");
      return;
    }
    tryOpenNode(id);
    return;
  }
  if (status[id] === "mastered") {
    alert("Нода уже открыта.");
  }
}

async function tryOpenNode(id) {
  const n = NODE_MAP[id];
  if (!n) return;

  const rings = RINGS.filter(r => r.big === id);
  const ready = rings.length > 0 ? hubAvailable(id)
                                 : (n.parents || []).every(p => status[p] === "mastered");
  if (!ready) { alert("Сначала пройди предпосылки."); return; }

  if (isAdmin) {
    status[id] = "mastered"; refresh(); await saveStatus(); return;
  }

  if (myBalance < 1) {
    alert("Нет очков. Сдай задание — после проверки админ начислит очко.");
    return;
  }

  if (!supa || !currentUser) { alert("Нет авторизации."); return; }

  try {
    const { error } = await supa.rpc("open_node", { p_node: id });
    if (error) {
      alert("Ошибка: " + error.message);
      return;
    }
  } catch(e) {
    alert("Ошибка соединения");
    return;
  }

  await loadBalance();
  await loadStatus();
  refresh();
}

wrap.addEventListener("mousedown", e => {
  const g = e.target.closest("[data-id]");
  if (g && e.button === 0) {
    const id = g.dataset.id;
    if (clickTimer) { cancelPendingToggle(); dblClickPending = true; }
    if (e.shiftKey && isAdmin) {
      if (selected.has(id)) selected.delete(id);
      else selected.add(id);
      refresh();
      return;
    }
    let group;
    if (isAdmin && selected.has(id)) {
      group = new Set(selected);
    } else {
      selected.clear();
      selected.add(id);
      group = new Set([id]);
      refresh();
    }
    if (isAdmin) {
      drag = {
        kind: "node", nodeId: id, start: { x: e.clientX, y: e.clientY },
        moved: false, group, initialPositions: {}
      };
      drag.group.forEach(gid => {
        const p = safePos(NODE_MAP[gid]);
        drag.initialPositions[gid] = p ? [...p] : [1200, 1200];
      });
    } else {
      drag = { kind: "node-readonly", nodeId: id, start: { x: e.clientX, y: e.clientY }, moved: false };
    }
    return;
  }

  if (e.shiftKey && e.button === 0 && isAdmin) {
    cancelPendingToggle();
    const sp = screenToSvg(e.clientX, e.clientY);
    drag = { kind: "select", startSvg: sp, currentSvg: sp, baseSelected: new Set(selected) };
    selRect.setAttribute("x", sp.x);
    selRect.setAttribute("y", sp.y);
    selRect.setAttribute("width", 0);
    selRect.setAttribute("height", 0);
    selRect.setAttribute("display", "block");
    return;
  }

  cancelPendingToggle();
  selected.clear();
  refresh();

  drag = { kind: "pan", start: { x: e.clientX, y: e.clientY }, vbStart: { x: vb.x, y: vb.y } };
  wrap.classList.add("panning");
});

window.addEventListener("mousemove", e => {
  if (!drag) return;

  if (drag.kind === "pan") {
    const rect = svg.getBoundingClientRect();
    const dx = (e.clientX - drag.start.x) * (vb.w / rect.width);
    const dy = (e.clientY - drag.start.y) * (vb.h / rect.height);
    vb.x = drag.vbStart.x - dx;
    vb.y = drag.vbStart.y - dy;
    applyVB();
    return;
  }

  if (drag.kind === "node" && isAdmin) {
    const dx = e.clientX - drag.start.x;
    const dy = e.clientY - drag.start.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    wrap.classList.add("dragging-node");

    const rect = svg.getBoundingClientRect();
    const dxSvg = dx * (vb.w / rect.width);
    const dySvg = dy * (vb.h / rect.height);

    drag.group.forEach(gid => {
      const n = NODE_MAP[gid];
      const [sx, sy] = drag.initialPositions[gid];
      n.pos = [sx + dxSvg, sy + dySvg];
      updateNodeVisual(gid);
      updateLinksFor(gid);
    });
    return;
  }

  if (drag.kind === "node-readonly") {
    const dx = e.clientX - drag.start.x;
    const dy = e.clientY - drag.start.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    wrap.classList.add("dragging-node");
    return;
  }

  if (drag.kind === "select") {
    drag.currentSvg = screenToSvg(e.clientX, e.clientY);
    const s = drag.startSvg, c = drag.currentSvg;
    const x = Math.min(s.x, c.x), y = Math.min(s.y, c.y);
    const w = Math.abs(s.x - c.x), h = Math.abs(s.y - c.y);
    selRect.setAttribute("x", x);
    selRect.setAttribute("y", y);
    selRect.setAttribute("width", w);
    selRect.setAttribute("height", h);

    const sx1 = x, sy1 = y, sx2 = x + w, sy2 = y + h;
    const base = drag.baseSelected || new Set();
    NODES.forEach(n => {
      const g = nodeEls[n.id];
      if (!g) return;
      const ring = g.querySelector(".sel-ring");
      if (!ring) return;
      const r = nodeRadius(n);
      const p = safePos(n);
      if (!p) return;
      const [cx, cy] = p;
      const hit = (cx + r >= sx1 && cx - r <= sx2 && cy + r >= sy1 && cy - r <= sy2);
      const on = hit || base.has(n.id);
      ring.setAttribute("stroke", THEME.selBorder());
      ring.setAttribute("opacity", on ? 0.95 : 0);
      ring.setAttribute("stroke-width", on ? 3.5 : 0);
    });
  }
});

window.addEventListener("mouseup", e => {
  if (!drag) return;
  if (drag.kind === "pan") {
    wrap.classList.remove("panning");
    drag = null;
    return;
  }
  if (drag.kind === "node" || drag.kind === "node-readonly") {
    wrap.classList.remove("dragging-node");
    if (!drag.moved) {
      const id = drag.nodeId;
      if (dblClickPending) {
        dblClickPending = false;
      } else if (id !== "ROOT") {
        pendingClickId = id;
        clickTimer = setTimeout(() => {
          clickTimer = null; pendingClickId = null;
          doToggle(id);
        }, 260);
      }
    } else if (drag.kind === "node" && isAdmin) {
      savePositions();
      selected.clear();
      drag.group.forEach(gid => selected.add(gid));
      refresh();
    }
    drag = null;
    return;
  }
  if (drag.kind === "select") {
    selRect.setAttribute("display", "none");
    const s = drag.startSvg, c = drag.currentSvg;
    const sx1 = Math.min(s.x, c.x), sy1 = Math.min(s.y, c.y);
    const sx2 = Math.max(s.x, c.x), sy2 = Math.max(s.y, c.y);
    const picked = new Set(drag.baseSelected || []);
    NODES.forEach(n => {
      const r = nodeRadius(n);
      const p = safePos(n);
      if (!p) return;
      const [cx, cy] = p;
      if (cx + r >= sx1 && cx - r <= sx2 && cy + r >= sy1 && cy - r <= sy2) picked.add(n.id);
    });
    selected.clear();
    picked.forEach(id => selected.add(id));
    refresh();
    drag = null;
  }
});

gNodes.addEventListener("dblclick", e => {
  if (!isAdmin) return;
  const g = e.target.closest("[data-id]");
  if (!g) return;
  openModal("edit", g.dataset.id);
});

/* ============================================================
   ТАЧ: долгий тап → мини-меню
   ============================================================ */
let touchTimer = null;
let touchStartTarget = null;
let touchMoved = false;

function showMobileMenu(id, clientX, clientY) {
  const n = NODE_MAP[id];
  if (!n) return;
  let menu = document.getElementById("mobile-menu");
  if (menu) menu.remove();
  menu = document.createElement("div");
  menu.id = "mobile-menu";
  menu.style.cssText = `
    position:fixed; z-index:300; left:${clientX}px; top:${clientY}px;
    background:var(--modal-bg); border:1px solid var(--modal-border);
    border-radius:8px; padding:6px; display:flex; flex-direction:column; gap:4px;
    box-shadow:var(--shadow-modal); font-size:13px; min-width:160px;
  `;

  if (n.attachment && n.attachment.path) {
    const btnOpen = document.createElement("button");
    btnOpen.textContent = "Открыть задание";
    btnOpen.style.cssText = `padding:8px 10px; border-radius:5px; border:1px solid var(--btn-border);
      background:var(--btn-bg); color:var(--fg); cursor:pointer; font-size:13px;`;
    btnOpen.addEventListener("click", () => {
      if (/^https?:\/\//i.test(n.attachment.path)) {
        window.open(n.attachment.path, "_blank", "noopener");
      } else {
        const a = document.createElement("a");
        a.href = n.attachment.path;
        a.download = n.attachment.name || "";
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      menu.remove();
    });
    menu.appendChild(btnOpen);
  }

  const btnToggle = document.createElement("button");
  const st = status[id];
  btnToggle.textContent = st === "mastered" ? "Снять отметку" : (st === "available" ? "Отметить пройдено" : "Недоступно");
  btnToggle.disabled = (st === "locked");
  btnToggle.style.cssText = `padding:8px 10px; border-radius:5px; border:1px solid var(--btn-border);
    background:var(--btn-bg); color:var(--fg); cursor:pointer; font-size:13px;`;
  btnToggle.addEventListener("click", () => { doToggle(id); menu.remove(); });
  menu.appendChild(btnToggle);

  document.body.appendChild(menu);

  const close = (ev) => {
    if (!menu.contains(ev.target)) {
      menu.remove();
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
    }
  };
  setTimeout(() => {
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
  }, 0);
}

gNodes.addEventListener("touchstart", e => {
  const g = e.target.closest("[data-id]");
  if (!g) return;
  const t = e.touches[0];
  touchStartTarget = g.dataset.id;
  touchMoved = false;
  if (touchTimer) clearTimeout(touchTimer);
  touchTimer = setTimeout(() => {
    if (!touchMoved) showMobileMenu(touchStartTarget, t.clientX, t.clientY);
  }, 500);
}, { passive: true });

gNodes.addEventListener("touchmove", e => {
  touchMoved = true;
  if (touchTimer) { clearTimeout(touchTimer); touchTimer = null; }
}, { passive: true });

gNodes.addEventListener("touchend", e => {
  if (touchTimer) { clearTimeout(touchTimer); touchTimer = null; }
  if (!touchMoved && touchStartTarget) {
    const id = touchStartTarget;
    const menu = document.getElementById("mobile-menu");
    if (!menu) {
      if (status[id] === "available") {
        doToggle(id);
      } else if (status[id] === "mastered") {
        doToggle(id);
      }
    }
  }
  touchStartTarget = null;
  touchMoved = false;
}, { passive: true });

/* ============================================================
   ВРАЩЕНИЕ (админ)
   ============================================================ */
function rotateSelection(deg) {
  if (!isAdmin) return;
  if (selected.size === 0) return;

  let sx = 0, sy = 0, count = 0;
  selected.forEach(id => {
    const p = safePos(NODE_MAP[id]);
    if (!p) return;
    sx += p[0]; sy += p[1]; count++;
  });
  if (!count) return;
  const cx = sx / count, cy = sy / count;

  const rad = deg * Math.PI / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);

  selected.forEach(id => {
    const n = NODE_MAP[id];
    const p = safePos(n);
    if (!p) return;
    const x = p[0] - cx, y = p[1] - cy;
    n.pos = [cx + x*cos - y*sin, cy + x*sin + y*cos];
  });

  selected.forEach(id => updateNodeVisual(id));
  LINKS.forEach(l => { if (selected.has(l.from) || selected.has(l.to)) updateLink(l); });
  savePositions();
}

window.addEventListener("keydown", e => {
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT")) return;
  if (!isAdmin) return;
  if (e.key === "[") rotateSelection(-15);
  else if (e.key === "]") rotateSelection(15);
  else if (e.altKey && e.key === "ArrowLeft") rotateSelection(-5);
  else if (e.altKey && e.key === "ArrowRight") rotateSelection(5);
  else if (e.ctrlKey && e.key === "a") { e.preventDefault(); NODES.forEach(n => selected.add(n.id)); refresh(); }
  else if (e.key === "Escape") { selected.clear(); refresh(); }
});

/* ============================================================
   ФОРМА КОЛЬЦА (админ)
   ============================================================ */
function setRingShape(shape) {
  if (!isAdmin) return;
  const ringIds = new Set();
  selected.forEach(id => {
    RINGS.forEach(r => { if (r.small.includes(id) || r.big === id) ringIds.add(r.id); });
  });
  if (ringIds.size === 0) { alert("Выдели ноду кольца (или несколько), чтобы задать форму."); return; }

  ringIds.forEach(rid => {
    const r = RINGS.find(rr => rr.id === rid);
    if (!r || !r.small || r.small.length === 0) return;
    r.shape = shape;

    if (shape === "circle") {
      const pts = r.small.map(id => NODE_MAP[id]).filter(Boolean).map(n => safePos(n)).filter(Boolean);
      if (pts.length < 2) return;
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;

      let rad = pts.reduce((s, p) => s + Math.hypot(p[0]-cx, p[1]-cy), 0) / pts.length;
      if (!rad || rad < 20) rad = 140;

      const angles = r.small.map(id => {
        const n = NODE_MAP[id];
        const p = safePos(n);
        if (!p) return 0;
        return Math.atan2(p[1]-cy, p[0]-cx);
      });
      const order = r.small.map((id, i) => ({ id, a: angles[i] }))
        .map(o => ({ ...o, a: o.a < 0 ? o.a + Math.PI*2 : o.a }))
        .sort((x, y) => x.a - y.a);

      r.small = order.map(o => o.id);

      const n = r.small.length;
      const start = order[0].a;
      r.small.forEach((id, i) => {
        const node = NODE_MAP[id];
        if (!node) return;
        const a = start + (2*Math.PI) * (i / n);
        node.pos = [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
      });

      if (r.big && NODE_MAP[r.big]) NODE_MAP[r.big].pos = [cx, cy];

      r.center = [cx, cy];
      r.radius = rad;

      r.small.forEach(id => updateNodeVisual(id));
      if (r.big && NODE_MAP[r.big]) updateNodeVisual(r.big);
    }
  });

  LINKS.forEach(l => {
    if (l.kind === "ring" && ringIds.has(l.ring_id)) updateLink(l);
    if (l.kind === "exit_to_big" && ringIds.has(l.ring_id)) updateLink(l);
  });

  saveRings();
  savePositions();
}

/* ============================================================
   СОЗДАНИЕ / УДАЛЕНИЕ КОЛЬЦА (админ)
   ============================================================ */
function nextRingId(prefix = "R_") {
  let i = 1;
  while (RINGS.some(r => r.id === prefix + i)) i++;
  return prefix + i;
}

function createRingFromSelection() {
  if (!isAdmin) return;
  const ids = [...selected].filter(id => NODE_MAP[id]);
  if (ids.length < 2) { alert("Выдели минимум 2 ноды, чтобы создать кольцо."); return; }

  const inRing = ids.filter(id => RINGS.some(r => r.small.includes(id) || r.big === id));
  if (inRing.length > 0) {
    if (!confirm("Ноды " + inRing.slice(0,3).join(", ") + (inRing.length > 3 ? "…" : "") + " уже в кольце. Убрать их из старых колец и создать новое?")) return;
    RINGS.forEach(r => {
      r.small = r.small.filter(s => !ids.includes(s));
      if (r.exit && ids.includes(r.exit)) r.exit = null;
      if (r.big && ids.includes(r.big)) r.big = null;
    });
  }

  const big = ids.find(id => NODE_MAP[id].size === "boss") || null;
  const smalls = big ? ids.filter(id => id !== big) : ids.slice();

  if (!big) alert("Среди выделенных нет boss-ноды. Кольцо создам без big — потом назначь его кнопкой «Назначить big».");

  if (big) {
    const bigNode = NODE_MAP[big];
    bigNode.parents = bigNode.parents || [];
    smalls.forEach(s => { if (!bigNode.parents.includes(s)) bigNode.parents.push(s); });
  }

  const pts = (smalls.length ? smalls : ids).map(id => NODE_MAP[id]).filter(Boolean).map(n => safePos(n)).filter(Boolean);
  if (!pts.length) return;
  const cx = pts.reduce((s,p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s,p) => s + p[1], 0) / pts.length;
  const rad = pts.reduce((s,p) => s + Math.hypot(p[0]-cx, p[1]-cy), 0) / pts.length;

  const rid = nextRingId();
  const ring = {
    id: rid, center: [cx, cy], radius: rad || 100,
    small: smalls.slice(), big: big, exit: smalls[0] || null,
    bigParents: smalls.slice(), terminal: false, shape: "custom"
  };
  RINGS.push(ring);

  rebuildAndDrawLinks();
  saveRings();
  savePositions();
  saveNodes();
  alert("Кольцо " + rid + " создано. big = " + (big || "не назначен") + ", small = " + smalls.join(", "));
}

function deleteRingFromSelection() {
  if (!isAdmin) return;
  const ids = new Set([...selected]);
  const affected = RINGS.filter(r => r.small.some(s => ids.has(s)) || (r.big && ids.has(r.big)));
  if (affected.length === 0) { alert("Среди выделенных нет нод, входящих в кольцо. Выдели любую ноду кольца и нажми ещё раз."); return; }

  for (let i = RINGS.length - 1; i >= 0; i--) {
    const r = RINGS[i];
    if (affected.includes(r)) RINGS.splice(i, 1);
  }
  rebuildAndDrawLinks();
  saveRings();
  savePositions();
  saveNodes();
  alert("Удалено кольцо(а): " + affected.map(r => r.id).join(", ") + ". Ноды остались.");
}

function assignBigFromSelection() {
  if (!isAdmin) return;
  const ids = [...selected].filter(id => NODE_MAP[id]);
  if (ids.length < 2) { alert("Выдели big-ноду (boss) и хотя бы одну small-ноду кольца."); return; }
  const bigId = ids.find(id => NODE_MAP[id].size === "boss");
  if (!bigId) { alert("Среди выделенных нет boss-ноды. Сделай нужную ноду типом boss в модалке."); return; }
  const smalls = ids.filter(id => id !== bigId);

  let ring = RINGS.find(r => r.small.some(s => smalls.includes(s)));
  if (!ring) {
    ring = {
      id: nextRingId(), center: [0,0], radius: 100,
      small: smalls.slice(), big: bigId, exit: smalls[0],
      bigParents: smalls.slice(), terminal: false, shape: "custom"
    };
    RINGS.push(ring);
  } else {
    ring.big = bigId;
    ring.small = smalls.slice();
    ring.exit = smalls[0] || null;
    ring.bigParents = smalls.slice();
  }

  const bigNode = NODE_MAP[bigId];
  if (bigNode) {
    bigNode.parents = bigNode.parents || [];
    smalls.forEach(s => { if (!bigNode.parents.includes(s)) bigNode.parents.push(s); });
  }

  const pts = smalls.map(id => NODE_MAP[id]).filter(Boolean).map(n => safePos(n)).filter(Boolean);
  if (pts.length) {
    const cx = pts.reduce((s,p) => s + p[0], 0) / pts.length;
    const cy = pts.reduce((s,p) => s + p[1], 0) / pts.length;
    const rad = pts.reduce((s,p) => s + Math.hypot(p[0]-cx, p[1]-cy), 0) / pts.length;
    ring.center = [cx, cy];
    ring.radius = rad || ring.radius;
  }

  rebuildAndDrawLinks();
  saveRings();
  savePositions();
  saveNodes();
  alert("big = " + bigId + " назначен для кольца " + ring.id);
}

/* ============================================================
   МОДАЛКА (админ)
   ============================================================ */
const modalBack = document.getElementById("modal-back");
const modalTitle = document.getElementById("modal-title");
const fId = document.getElementById("f-id");
const fTitle = document.getElementById("f-title");
const fSub = document.getElementById("f-sub");
const fTask = document.getElementById("f-task");
const fSkill = document.getElementById("f-skill");
const fSize = document.getElementById("f-size");
const fColor = document.getElementById("f-color");
const fParents = document.getElementById("f-parents");
const fAttach = document.getElementById("f-attach");
const fAttachPreview = document.getElementById("f-attach-preview");
const fAttachClear = document.getElementById("f-attach-clear");
const btnDelete = document.getElementById("modal-delete");

let modalMode = "add";
let editingId = null;
let addParent = null;

function renderAttachPreview(path) {
  if (!fAttachPreview) return;
  fAttachPreview.innerHTML = "";
  if (!path) {
    if (fAttachClear) fAttachClear.style.display = "none";
    return;
  }
  if (isImagePath(path)) {
    const img = document.createElement("img");
    img.src = path;
    img.alt = "";
    img.onerror = () => {
      fAttachPreview.innerHTML = "";
      const err = document.createElement("div");
      err.className = "file-link";
      err.textContent = "⚠ файл не найден: " + path;
      fAttachPreview.appendChild(err);
    };
    fAttachPreview.appendChild(img);
  } else {
    const a = document.createElement("a");
    a.href = path;
    a.target = "_blank";
    a.rel = "noopener";
    a.className = "file-link";
    a.textContent = "📎 " + path;
    fAttachPreview.appendChild(a);
  }
  if (fAttachClear) fAttachClear.style.display = "";
}

function clearAttachSelection() {
  if (fAttach) fAttach.value = "";
  renderAttachPreview("");
}

if (fAttach) {
  fAttach.addEventListener("input", () => renderAttachPreview(fAttach.value.trim()));
  fAttach.addEventListener("change", () => renderAttachPreview(fAttach.value.trim()));
}
if (fAttachClear) {
  fAttachClear.addEventListener("click", () => clearAttachSelection());
}

function openModal(mode, nodeIdOrParent) {
  if (!isAdmin) return;
  cancelPendingToggle();
  modalMode = mode;
  if (mode === "add") {
    addParent = nodeIdOrParent;
    modalTitle.textContent = "Добавить ноду от " + addParent;
    fId.readOnly = false;
    fId.value = ""; fTitle.value = ""; fSub.value = "";
    fTask.value = ""; fSkill.value = ""; fSize.value = "small";
    fColor.value = "#a7ff00";
    fParents.value = addParent || "";
    btnDelete.style.display = "none";
    btnDelete.dataset.id = "";
    clearAttachSelection();
  } else if (mode === "edit") {
    editingId = nodeIdOrParent;
    const n = NODE_MAP[editingId];
    if (!n) return;
    modalTitle.textContent = "Редактировать: " + editingId;
    fId.value = n.id; fId.readOnly = true;
    fTitle.value = n.title || ""; fSub.value = n.sub || "";
    fTask.value = n.task || ""; fSkill.value = n.skill || "";
    fSize.value = n.size || "small";
    const allowedColors = ["#ffd700", "#ffad00", "#ff4200", "#a7ff00"];
    fColor.value = allowedColors.includes((n.color || "").toLowerCase())
      ? n.color.toLowerCase() : "#ffd700";
    fParents.value = (n.parents || []).join(", ");
    btnDelete.style.display = (editingId === "ROOT") ? "none" : "";
    btnDelete.dataset.id = editingId;
    fAttach.value = (n.attachment && n.attachment.path) ? n.attachment.path : "";
    renderAttachPreview(fAttach.value);
  }
  modalBack.classList.add("visible");
}

document.getElementById("btn-add-node").addEventListener("click", () => {
  if (!isAdmin) return;
  if (selected.size !== 1) { alert("Выдели ровно одну ноду и нажми кнопку."); return; }
  openModal("add", [...selected][0]);
});

document.getElementById("modal-cancel").addEventListener("click", () => {
  modalBack.classList.remove("visible");
  fId.readOnly = false;
});

document.getElementById("modal-ok").addEventListener("click", async () => {
  if (!isAdmin) return;
  const id = fId.value.trim();
  const title = fTitle.value.trim();
  if (!id) { alert("Укажи ID"); return; }
  if (modalMode === "add" && NODE_MAP[id]) { alert("ID уже существует"); return; }

  let parents = fParents.value.split(",").map(s => s.trim()).filter(Boolean);

  const checkId = modalMode === "edit" ? editingId : id;
  for (const p of parents) {
    if (p === checkId) { alert("Узел не может быть родителем сам себе."); return; }
    if (!NODE_MAP[p]) { alert("Родитель не найден: " + p); return; }
    const desc = descendantsOf(checkId);
    if (desc.includes(p)) { alert("Цикл: " + p + " является потомком " + checkId + "."); return; }
  }

  const size = fSize.value;
  const allowedColors = ["#ffd700", "#ffad00", "#ff4200", "#a7ff00"];
  let color = (fColor.value || "").trim().toLowerCase();
  if (!allowedColors.includes(color)) color = "#ffd700";

  const attachPath = (fAttach && fAttach.value || "").trim();
  let attachment = null;
  if (attachPath) {
    if (/^https?:\/\//i.test(attachPath)) {
      if (!/^https:\/\//i.test(attachPath)) {
        alert("Внешние ссылки допускаются только с https://");
        return;
      }
      attachment = { path: attachPath, name: attachPath.split("/").pop() || attachPath, type: "url" };
    } else {
      attachment = { path: attachPath, name: attachPath.split("/").pop() || "", type: isImagePath(attachPath) ? "image" : "file" };
    }
  }

  if (modalMode === "add") {
    const parent = NODE_MAP[parents[0]] || NODE_MAP[addParent];
    let pos = [1200, 1200];
    const pp = safePos(parent);
    if (pp) pos = [pp[0] + 160, pp[1] + 60];
    const n = {
      id, title: title || id, sub: fSub.value.trim(),
      task: fTask.value.trim(), skill: fSkill.value.trim(),
      size, color, terminal:false, parents, pos,
      attachment
    };
    addNode(n);
    status[id] = "locked";
    createNodeVisual(n);
    rebuildAndDrawLinks();
    await saveNodes();
    await saveStatus();
  } else if (modalMode === "edit") {
    const n = NODE_MAP[editingId];
    n.title = title || n.title;
    n.sub = fSub.value.trim();
    n.task = fTask.value.trim();
    n.skill = fSkill.value.trim();
    n.size = size;
    n.color = color;
    n.parents = parents;
    n.attachment = attachment;

    if (nodeEls[n.id]) {
      gNodes.removeChild(nodeEls[n.id]);
      if (nodeEls[n.id]._label) gLabels.removeChild(nodeEls[n.id]._label);
      delete nodeEls[n.id];
    }
    createNodeVisual(n);
    rebuildAndDrawLinks();
    await saveNodes();
    await saveStatus();
  }

  modalBack.classList.remove("visible");
  fId.readOnly = false;
});

/* ============================================================
   УДАЛЕНИЕ НОДЫ (админ)
   ============================================================ */
async function deleteNode(id) {
  if (!isAdmin) return;
  if (!id) { alert("Не выбран ID для удаления."); return; }
  if (id === "ROOT") { alert("ROOT удалить нельзя."); return; }
  if (!NODE_MAP[id]) { alert("Нода «" + id + "» не найдена."); return; }

  const children = childrenOf(id);
  if (children.length > 0) {
    alert("Нельзя удалить «" + id + "»: у неё есть дочерние (" + children.slice(0,5).join(", ") + (children.length > 5 ? "…" : "") + ").");
    return;
  }

  RINGS.forEach(r => {
    r.small = r.small.filter(s => s !== id);
    if (r.exit === id) r.exit = null;
    if (r.big === id) r.big = null;
    if (Array.isArray(r.bigParents)) r.bigParents = r.bigParents.filter(p => p !== id);
  });
  for (let i = RINGS.length - 1; i >= 0; i--) {
    const r = RINGS[i];
    if ((!r.small || r.small.length === 0) && !r.big) RINGS.splice(i, 1);
  }

  const idx = NODES.findIndex(n => n.id === id);
  if (idx !== -1) NODES.splice(idx, 1);
  delete NODE_MAP[id];
  delete status[id];
  selected.delete(id);

  if (nodeEls[id]) {
    if (nodeEls[id]._label) gLabels.removeChild(nodeEls[id]._label);
    gNodes.removeChild(nodeEls[id]);
    delete nodeEls[id];
  }

  if (supa && isAdmin) {
    try { await supa.from("nodes").delete().eq("id", id); } catch(e) {}
    try { await supa.from("rings").delete().in("id", RINGS.length ? RINGS.map(r => r.id) : ["__none__"]); } catch(e) {}
  }

  savePositions();
  rebuildAndDrawLinks();
  await saveNodes();
  await saveStatus();
}

btnDelete.addEventListener("click", async (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (!isAdmin) return;
  const id = btnDelete.dataset.id || editingId;
  modalBack.classList.remove("visible");
  fId.readOnly = false;
  await deleteNode(id);
});

/* ============================================================
   КНОПКИ
   ============================================================ */
(function bindRingButtons() {
  const bind = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", fn);
  };
  bind("btn-ring-circle", () => setRingShape("circle"));
  bind("btn-ring-custom", () => setRingShape("custom"));
  bind("btn-ring-new",    () => createRingFromSelection());
  bind("btn-ring-del",    () => deleteRingFromSelection());
  bind("btn-ring-big",    () => assignBigFromSelection());
})();

document.getElementById("btn-reset").addEventListener("click", async () => {
  NODES.forEach(n => status[n.id] = "locked");
  status["ROOT"] = "mastered";
  refresh();
  await saveStatus();
});

document.getElementById("btn-demo").addEventListener("click", async () => {
  NODES.forEach(n => status[n.id] = "mastered");
  refresh();
  await saveStatus();
});

document.getElementById("btn-reset-pos").addEventListener("click", () => {
  if (!isAdmin) return;
  localStorage.removeItem(POS_KEY);
  localStorage.removeItem(RINGS_KEY);
  NODES.forEach(n => { if (INITIAL_POS[n.id]) n.pos = [...INITIAL_POS[n.id]]; });
  NODES.forEach(n => updateNodeVisual(n.id));
  LINKS.forEach(l => updateLink(l));
  refresh();
  saveNodes();
});

document.getElementById("btn-save-pos").addEventListener("click", () => {
  if (!isAdmin) return;
  savePositions(); saveRings();
});

document.getElementById("btn-export-pos").addEventListener("click", () => {
  if (!isAdmin) return;
  const out = {};
  NODES.forEach(n => out[n.id] = n.pos);
  const blob = new Blob([JSON.stringify(out, null, 2)], {type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "tree_positions.json"; a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("btn-import-pos").addEventListener("click", () => {
  if (!isAdmin) return;
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = ".json";
  inp.onchange = () => {
    const file = inp.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        NODES.forEach(n => {
          if (data[n.id] && Array.isArray(data[n.id])) n.pos = [...data[n.id]];
        });
        NODES.forEach(n => updateNodeVisual(n.id));
        LINKS.forEach(l => updateLink(l));
        savePositions();
        refresh();
      } catch(err) { alert("Не удалось прочитать JSON"); }
    };
    reader.readAsText(file);
  };
  inp.click();
});

/* ============================================================
   ЗУМ
   ============================================================ */
wrap.addEventListener("wheel", e => {
  e.preventDefault();
  const factor = e.deltaY > 0 ? 1.1 : 0.9;
  const rect = svg.getBoundingClientRect();
  const mx = e.clientX - rect.left, my = e.clientY - rect.top;
  const wx = vb.x + (mx/rect.width)*vb.w;
  const wy = vb.y + (my/rect.height)*vb.h;
  vb.w *= factor; vb.h *= factor;
  vb.x = wx - (mx/rect.width)*vb.w;
  vb.y = wy - (my/rect.height)*vb.h;
  applyVB();
}, { passive:false });

let tooltipHideTimer = null;

function scheduleHideTooltip() {
  if (tooltipHideTimer) clearTimeout(tooltipHideTimer);
  tooltipHideTimer = setTimeout(() => hideTooltip(), 250);
}

gNodes.addEventListener("mousemove", e => {
  const g = e.target.closest("[data-id]");
  if (!g) { scheduleHideTooltip(); return; }
  if (tooltipHideTimer) { clearTimeout(tooltipHideTimer); tooltipHideTimer = null; }
  showTooltip(g.dataset.id, e);
});
gNodes.addEventListener("mouseleave", scheduleHideTooltip);

tooltip.addEventListener("mouseenter", () => {
  if (tooltipHideTimer) { clearTimeout(tooltipHideTimer); tooltipHideTimer = null; }
});
tooltip.addEventListener("mouseleave", scheduleHideTooltip);

/* ============================================================
   ТЕМА
   ============================================================ */
function applyTheme(theme) {
  document.body.classList.remove("theme-dark", "theme-light");
  document.body.classList.add(theme === "light" ? "theme-light" : "theme-dark");
  try { localStorage.setItem("prog_tree_theme", theme); } catch(e) {}

  NODES.forEach(n => updateNodeVisual(n.id));
  LINKS.forEach(l => updateLink(l));
  refresh();
}

(function initTheme() {
  let theme = "dark";
  try {
    const saved = localStorage.getItem("prog_tree_theme");
    if (saved === "light" || saved === "dark") theme = saved;
    else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) theme = "light";
  } catch(e) {}
  applyTheme(theme);
  const btn = document.getElementById("btn-theme");
  if (btn) {
    btn.textContent = "Тема: " + (theme === "dark" ? "тёмная" : "светлая");
    btn.addEventListener("click", () => {
      const cur = document.body.classList.contains("theme-light") ? "light" : "dark";
      const next = cur === "light" ? "dark" : "light";
      applyTheme(next);
      btn.textContent = "Тема: " + (next === "dark" ? "тёмная" : "светлая");
    });
  }
})();

/* ============================================================
   ПОИСК ПО ЗАГОЛОВКУ
   ============================================================ */
const searchInput = document.getElementById("search-input");
const searchResults = document.getElementById("search-results");
let searchHighlightTimer = null;

function searchNodes(query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) return [];
  return NODES.filter(n =>
    (n.title || "").toLowerCase().includes(q) ||
    (n.id || "").toLowerCase().includes(q)
  ).slice(0, 20);
}

function renderSearchResults(list) {
  if (!searchResults) return;
  searchResults.innerHTML = "";
  if (!list || list.length === 0) { searchResults.classList.remove("visible"); return; }
  list.forEach(n => {
    const item = document.createElement("div");
    item.className = "sr-item";
    item.innerHTML = `${escapeHtml(n.title || n.id)}<span class="sr-id">${escapeHtml(n.id)}</span>`;
    item.addEventListener("click", () => { focusNode(n.id); searchResults.classList.remove("visible"); });
    searchResults.appendChild(item);
  });
  searchResults.classList.add("visible");
}

function focusNode(id, opts = {}) {
  const n = NODE_MAP[id];
  const p = safePos(n);
  if (!p) return;
  const [cx, cy] = p;
  const targetW = opts.w || 900;
  const targetH = opts.h || targetW * (H / W);
  animateVB({ x: cx - targetW / 2, y: cy - targetH / 2, w: targetW, h: targetH }, 350);
  highlightNode(id);
}

function highlightNode(id) {
  if (searchHighlightTimer) clearTimeout(searchHighlightTimer);
  const g = nodeEls[id];
  if (g) {
    g.setAttribute("filter", "url(#selGlow)");
    const ring = g.querySelector(".sel-ring");
    if (ring) {
      ring.setAttribute("stroke", "#ffffff");
      ring.setAttribute("opacity", 1);
      ring.setAttribute("stroke-width", 5);
      ring.setAttribute("r", nodeRadius(NODE_MAP[id]) + 10);
    }
  }
  searchHighlightTimer = setTimeout(() => {
    if (g) {
      if (!selected.has(id)) g.removeAttribute("filter");
      const ring = g.querySelector(".sel-ring");
      if (ring && !selected.has(id)) {
        ring.setAttribute("opacity", 0);
        ring.setAttribute("stroke-width", 0);
      }
    }
    refresh();
  }, 1600);
}

let vbAnim = null;
function animateVB(target, duration = 300) {
  if (vbAnim) cancelAnimationFrame(vbAnim);
  const start = { ...vb };
  const t0 = performance.now();
  function step(now) {
    const t = Math.min(1, (now - t0) / duration);
    const e = 1 - Math.pow(1 - t, 3);
    vb.x = start.x + (target.x - start.x) * e;
    vb.y = start.y + (target.y - start.y) * e;
    vb.w = start.w + (target.w - start.w) * e;
    vb.h = start.h + (target.h - start.h) * e;
    applyVB();
    if (t < 1) { vbAnim = requestAnimationFrame(step); } else { vbAnim = null; }
  }
  vbAnim = requestAnimationFrame(step);
}

if (searchInput) {
  searchInput.addEventListener("input", () => {
    const list = searchNodes(searchInput.value);
    renderSearchResults(list);
  });
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const list = searchNodes(searchInput.value);
      if (list.length > 0) { focusNode(list[0].id); searchResults.classList.remove("visible"); }
    }
    if (e.key === "Escape") { searchInput.value = ""; searchResults.classList.remove("visible"); }
  });
}

document.addEventListener("mousedown", (e) => {
  if (searchResults && !searchResults.contains(e.target) && e.target !== searchInput) {
    searchResults.classList.remove("visible");
  }
});

/* ============================================================
   ПРОГРЕСС СТУДЕНТОВ + БАЛАНСЫ (админ)
   ============================================================ */
const studentsModalBack = document.getElementById("students-modal-back");
const studentsProgressBody = document.getElementById("students-progress-body");

function openStudentsModal() {
  if (!isAdmin) return;
  studentsModalBack.classList.add("visible");
  loadStudentsProgress();
}
function closeStudentsModal() {
  studentsModalBack.classList.remove("visible");
}

document.getElementById("btn-students-progress")?.addEventListener("click", openStudentsModal);
document.getElementById("students-modal-close")?.addEventListener("click", closeStudentsModal);
studentsModalBack?.addEventListener("mousedown", (e) => {
  if (e.target === studentsModalBack) closeStudentsModal();
});

async function loadStudentsProgress() {
  if (!studentsProgressBody) return;
  studentsProgressBody.textContent = "Загрузка…";

  if (!supa) { studentsProgressBody.textContent = "Supabase не подключён."; return; }

  const { data, error } = await supa.rpc("students_balances");
  if (error) {
    studentsProgressBody.textContent = "Ошибка: " + error.message;
    return;
  }
  if (!data || data.length === 0) {
    studentsProgressBody.textContent = "Пока нет пользователей.";
    return;
  }

  const table = document.createElement("table");
  table.innerHTML = `
    <thead>
      <tr>
        <th>Email</th>
        <th>Баланс</th>
        <th>Потрачено</th>
        <th>Начислено</th>
        <th>Действия</th>
      </tr>
    </thead>
    <tbody></tbody>
  `;
  const tbody = table.querySelector("tbody");

  data.forEach(row => {
    const tr = document.createElement("tr");
    tr.className = "student-row";
    tr.dataset.email = row.email || "";

    const tdEmail = document.createElement("td");
    tdEmail.className = "sp-email";
    tdEmail.textContent = row.email || "—";

    const tdBal = document.createElement("td");
    tdBal.className = "sp-count";
    tdBal.textContent = String(row.balance ?? 0);

    const tdSpent = document.createElement("td");
    tdSpent.textContent = String(row.spent ?? 0);

    const tdTotal = document.createElement("td");
    tdTotal.textContent = String(row.points ?? 0);

    const tdActions = document.createElement("td");
    tdActions.style.whiteSpace = "nowrap";

    const btnPlus = document.createElement("button");
    btnPlus.textContent = "+1";
    btnPlus.style.cssText = "padding:3px 8px;margin-right:4px;font-size:12px;";
    btnPlus.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      await changePoints(row.email, +1);
    });

    const btnMinus = document.createElement("button");
    btnMinus.textContent = "−1";
    btnMinus.style.cssText = "padding:3px 8px;margin-right:4px;font-size:12px;";
    btnMinus.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      await changePoints(row.email, -1);
    });

    tdActions.append(btnPlus, btnMinus);

    tr.append(tdEmail, tdBal, tdSpent, tdTotal, tdActions);
    tbody.appendChild(tr);
  });

  studentsProgressBody.innerHTML = "";
  studentsProgressBody.appendChild(table);
}

async function changePoints(email, delta) {
  if (!isAdmin) return;
  if (!supa) { alert("Supabase не подключён"); return; }
  if (!email) { alert("Email не указан"); return; }

  const { error } = await supa.rpc("admin_add_points", {
    p_email: email,
    p_delta: delta
  });
  if (error) { alert("Ошибка: " + error.message); return; }

  await loadStudentsProgress();
  await loadBalance();
}

const btnAddPointsManual = document.getElementById("btn-add-points-manual");
if (btnAddPointsManual) {
  btnAddPointsManual.addEventListener("click", async () => {
    if (!isAdmin) return;
    const email = (document.getElementById("pts-email").value || "").trim().toLowerCase();
    const delta = parseInt(document.getElementById("pts-delta").value, 10);
    if (!email) { alert("Укажи email"); return; }
    if (!delta || isNaN(delta) || delta <= 0) { alert("Укажи положительное число"); return; }

    const { error } = await supa.rpc("admin_add_points", { p_email: email, p_delta: delta });
    if (error) { alert("Ошибка: " + error.message); return; }

    document.getElementById("pts-email").value = "";
    document.getElementById("pts-delta").value = "1";
    await loadStudentsProgress();
  });
}

/* ============================================================
   MOBILE MENU (свайп / кнопка)
   ============================================================ */
const btnMenuToggle = document.getElementById("btn-menu-toggle");
const controlsPanel = document.getElementById("controls");
const menuBackdrop = document.getElementById("menu-backdrop");

function openMobileMenu() {
  controlsPanel.classList.add("open");
  menuBackdrop.classList.add("visible");
}
function closeMobileMenu() {
  controlsPanel.classList.remove("open");
  menuBackdrop.classList.remove("visible");
}

btnMenuToggle?.addEventListener("click", () => {
  if (controlsPanel.classList.contains("open")) closeMobileMenu();
  else openMobileMenu();
});

menuBackdrop?.addEventListener("click", closeMobileMenu);

/* свайп слева направо от левого края — открыть; свайп влево — закрыть */
let touchStartX = 0, touchStartY = 0, touchActive = false;

document.addEventListener("touchstart", (e) => {
  if (e.touches.length !== 1) return;
  const t = e.touches[0];
  touchStartX = t.clientX;
  touchStartY = t.clientY;
  // старт только у левого края (первые 30px)
  touchActive = t.clientX <= 30;
}, { passive: true });

document.addEventListener("touchend", (e) => {
  if (!touchActive) return;
  touchActive = false;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStartX;
  const dy = Math.abs(t.clientY - touchStartY);
  if (dx > 60 && dy < 60) openMobileMenu(); // свайп вправо
}, { passive: true });

/* закрытие свайпом влево внутри панели */
let panelTouchX = 0;
controlsPanel?.addEventListener("touchstart", (e) => {
  if (e.touches.length !== 1) return;
  panelTouchX = e.touches[0].clientX;
}, { passive: true });

controlsPanel?.addEventListener("touchend", (e) => {
  const t = e.changedTouches[0];
  const dx = t.clientX - panelTouchX;
  if (dx < -60) closeMobileMenu();
}, { passive: true });


/* ============================================================
   TOUCH ZOOM + PAN + DOUBLE TAP
   ============================================================ */
let pinchState = null;
let panState = null;
let lastTapTime = 0;
let lastTapX = 0, lastTapY = 0;

function zoomAt(clientX, clientY, factor) {
  const rect = svg.getBoundingClientRect();
  const mx = clientX - rect.left, my = clientY - rect.top;
  const wx = vb.x + (mx / rect.width) * vb.w;
  const wy = vb.y + (my / rect.height) * vb.h;
  vb.w *= factor; vb.h *= factor;
  vb.x = wx - (mx / rect.width) * vb.w;
  vb.y = wy - (my / rect.height) * vb.h;
  applyVB();
}

wrap.addEventListener("touchstart", e => {
  if (e.touches.length === 2) {
    const [t1, t2] = e.touches;
    pinchState = {
      dist: Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY),
      cx: (t1.clientX + t2.clientX) / 2,
      cy: (t1.clientY + t2.clientY) / 2
    };
    panState = null;
  } else if (e.touches.length === 1) {
    const t = e.touches[0];
    panState = { x: t.clientX, y: t.clientY, vbx: vb.x, vby: vb.y, moved: false };
  }
}, { passive: true });

wrap.addEventListener("touchmove", e => {
  if (e.touches.length === 2 && pinchState) {
    e.preventDefault();
    const [t1, t2] = e.touches;
    const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
    const factor = pinchState.dist / dist;
    zoomAt(pinchState.cx, pinchState.cy, factor);
    pinchState.dist = dist;
    pinchState.cx = (t1.clientX + t2.clientX) / 2;
    pinchState.cy = (t1.clientY + t2.clientY) / 2;
    return;
  }
  if (e.touches.length === 1 && panState) {
    const t = e.touches[0];
    const dx = t.clientX - panState.x;
    const dy = t.clientY - panState.y;
    if (!panState.moved && Math.hypot(dx, dy) < 6) return;
    panState.moved = true;
    const rect = svg.getBoundingClientRect();
    vb.x = panState.vbx - dx * (vb.w / rect.width);
    vb.y = panState.vby - dy * (vb.h / rect.height);
    applyVB();
  }
}, { passive: false });

wrap.addEventListener("touchend", e => {
  if (e.touches.length < 2) pinchState = null;
  if (e.touches.length === 0) panState = null;

  // Двойной тап (только если был один палец и без движения)
  if (e.changedTouches.length === 1 && e.touches.length === 0) {
    const t = e.changedTouches[0];
    const now = Date.now();
    const dx = t.clientX - lastTapX;
    const dy = t.clientY - lastTapY;
    const near = Math.hypot(dx, dy) < 40; // в пределах 40px

    // не реагируем, если тап был по ноде (там клик = toggle)
    const onNode = document.elementFromPoint(t.clientX, t.clientY)?.closest?.("[data-id]");

    if (!onNode && near && now - lastTapTime < 320) {
      // двойной тап — зум к точке
      zoomAt(t.clientX, t.clientY, 0.8);
      lastTapTime = 0;
    } else {
      lastTapTime = now;
      lastTapX = t.clientX;
      lastTapY = t.clientY;
    }
  }
}, { passive: true });

/* ============================================================
   СТАРТ
   ============================================================ */
(async function start() {
  await initAuth();
  await loadNodes();
  await loadRings();
  await loadStatus();
  await loadBalance();

  Object.keys(nodeEls).forEach(id => {
    const g = nodeEls[id];
    if (g) {
      if (g._label && g._label.parentNode) g._label.parentNode.removeChild(g._label);
      if (g.parentNode) g.parentNode.removeChild(g);
    }
    delete nodeEls[id];
  });
  gNodes.innerHTML = "";
  gLabels.innerHTML = "";
  NODES.forEach(createNodeVisual);

  buildLinks();
  drawAllLinks();
  refresh();
})();