// @ts-check

import { createSupabaseClient } from "./infra/supabaseClient.js";
import { getThemeColors } from "./infra/theme.js";

import { SupabaseNodeRepository } from "./repositories/supabase/SupabaseNodeRepository.js";
import { SupabaseRingRepository } from "./repositories/supabase/SupabaseRingRepository.js";
import { SupabaseProgressRepository } from "./repositories/supabase/SupabaseProgressRepository.js";
import { SupabaseBalanceRepository } from "./repositories/supabase/SupabaseBalanceRepository.js";
import { SupabaseAuthRepository } from "./repositories/supabase/SupabaseAuthRepository.js";

import { LocalNodeRepository } from "./repositories/local/LocalNodeRepository.js";
import { LocalRingRepository } from "./repositories/local/LocalRingRepository.js";
import { LocalProgressRepository } from "./repositories/local/LocalProgressRepository.js";
import { LocalBalanceRepository } from "./repositories/local/LocalBalanceRepository.js";
import { LocalAuthRepository } from "./repositories/local/LocalAuthRepository.js";

import { AuthService } from "./services/AuthService.js";
import { BalanceService } from "./services/BalanceService.js";
import { TreeService } from "./services/TreeService.js";
import { ProgressService } from "./services/ProgressService.js";

import { AuthStore } from "./store/AuthStore.js";
import { TreeStore } from "./store/TreeStore.js";

import { TreeView } from "./views/TreeView.js";
import { TooltipView } from "./views/TooltipView.js";
import { ModalView } from "./views/ModalView.js";
import { ControlsView } from "./views/ControlsView.js";
import { SearchView } from "./views/SearchView.js";
import { StudentsView } from "./views/StudentsView.js";
import { MobileMenuView } from "./views/MobileMenuView.js";

import { TreeController } from "./controllers/TreeController.js";
import { AuthController } from "./controllers/AuthController.js";
import { AdminController } from "./controllers/AdminController.js";
import { ContextMenuView } from "./views/ContextMenuView.js";

async function main() {
    // Применяем тему сразу, чтобы не было мига тёмной при загрузке

    let currentTheme = "dark";
    try {
        const saved = localStorage.getItem("prog_tree_theme");
        if (saved === "light" || saved === "dark") currentTheme = saved;
    } catch (e) { }
    document.body.classList.remove("theme-dark", "theme-light");
    document.body.classList.add(currentTheme === "light" ? "theme-light" : "theme-dark");

    const supa = createSupabaseClient();
    const useSupabase = !!supa;

    const nodeRepo = useSupabase ? new SupabaseNodeRepository(supa) : new LocalNodeRepository();
    const ringRepo = useSupabase ? new SupabaseRingRepository(supa) : new LocalRingRepository();
    const progressRepo = useSupabase ? new SupabaseProgressRepository(supa) : new LocalProgressRepository();
    const balanceRepo = useSupabase ? new SupabaseBalanceRepository(supa) : new LocalBalanceRepository();
    const authRepo = useSupabase ? new SupabaseAuthRepository(supa) : new LocalAuthRepository();

    const authService = new AuthService(authRepo);
    const balanceService = new BalanceService({ balanceRepo, authService });
    const treeService = new TreeService({ nodeRepo, ringRepo, progressRepo, authService });
    const authStore = new AuthStore();
    const treeStore = new TreeStore();
    const contextMenuView = new ContextMenuView();

    const progressService = new ProgressService({
        authService,
        treeService,
        balanceService,
        authStore,
    });

    const svgEl = document.getElementById("tree");
    const wrapEl = document.getElementById("wrap");
    if (!svgEl || !wrapEl) throw new Error("Не найдены элементы #tree или #wrap");

    const treeView = new TreeView({ svg: svgEl, wrap: wrapEl, theme: getThemeColors });
    const tooltipView = new TooltipView();
    const modalView = new ModalView();
    const controlsView = new ControlsView();
    const searchView = new SearchView();
    const studentsView = new StudentsView();
    const mobileMenuView = new MobileMenuView();

    const treeController = new TreeController({
        progressService,
        treeService,
        authService,
        treeStore,
        treeView,
        tooltipView,
        contextMenuView,
    });

    const authController = new AuthController({
        authService,
        authStore,
        controlsView,
    });

    const adminController = new AdminController({
        treeService,
        authService,
        balanceService,
        treeStore,
        modalView,
        studentsView,
    });

    document.getElementById("btn-add-node")?.addEventListener("click", () => {
        const selected = [...treeStore.getSelected()];
        if (selected.length !== 1) { alert("Выдели ровно одну ноду"); return; }
        adminController.openAddModal(selected[0]);
    });
    document.getElementById("btn-ring-new")?.addEventListener("click", () => adminController.createRingFromSelection());
    document.getElementById("btn-ring-del")?.addEventListener("click", () => adminController.deleteRingFromSelection());
    document.getElementById("btn-ring-big")?.addEventListener("click", () => adminController.assignBigFromSelection());
    document.getElementById("btn-ring-circle")?.addEventListener("click", () => adminController.setRingShape("circle"));
    document.getElementById("btn-ring-custom")?.addEventListener("click", () => adminController.setRingShape("custom"));
    document.getElementById("btn-students-progress")?.addEventListener("click", () => adminController.openStudentsModal());
    document.getElementById("btn-reset")?.addEventListener("click", () => adminController.resetProgress());
    document.getElementById("btn-demo")?.addEventListener("click", () => adminController.demoAll());

    treeController.onEditRequest = (id) => adminController.openEditModal(id);

    // При смене пользователя (логин/логаут) перезагружаем баланс и дерево
    authService.onChange(async (user, role) => {
        authStore.setUser(user, role);
        await balanceService.reload();
        authStore.setPoints(balanceService.points);
        const tree = await treeService.load();
        treeStore.setTree(tree);
    });

    await authController.init();
    await balanceService.reload();
    authStore.setPoints(balanceService.points);

    const tree = await treeService.load();
    treeStore.setTree(tree);

    tooltipView.el.addEventListener("mouseenter", () => tooltipView.cancelHide());
    tooltipView.el.addEventListener("mouseleave", () => tooltipView.scheduleHide());

    function applyTheme(theme) {
        document.body.classList.remove("theme-dark", "theme-light");
        document.body.classList.add(theme === "light" ? "theme-light" : "theme-dark");
        try { localStorage.setItem("prog_tree_theme", theme); } catch (e) { }
        controlsView.renderThemeButton(theme);
        // Полная перерисовка с новыми цветами темы
        treeView.render(treeStore.getTree(), treeStore.getSelected());
    }

    applyTheme(currentTheme);
    controlsView.onThemeClick = () => {
        currentTheme = currentTheme === "light" ? "dark" : "light";
        applyTheme(currentTheme);
    };

    searchView.onQueryChange = (query) => {
        const q = (query || "").trim().toLowerCase();
        if (!q) { searchView.renderResults([]); return; }
        const tree = treeStore.getTree();
        const list = tree.allNodes().filter(n =>
            (n.title || "").toLowerCase().includes(q) ||
            (n.id || "").toLowerCase().includes(q)
        ).slice(0, 20);
        searchView.renderResults(list);
    };
    searchView.onSelect = (id) => {
        const tree = treeStore.getTree();
        const node = tree.getNode(id);
        if (!node) return;
        const [cx, cy] = node.pos;
        const targetW = 900;
        const targetH = targetW * (2700 / 2600);
        treeView.vb = { x: cx - targetW / 2, y: cy - targetH / 2, w: targetW, h: targetH };
        treeView.svg.setAttribute("viewBox", `${treeView.vb.x} ${treeView.vb.y} ${treeView.vb.w} ${treeView.vb.h}`);
        treeView.flashNode(id);
    };

    studentsView.onAddPoints = async (email, delta) => {
        await adminController.addPoints(email, delta);
        const list = await balanceService.listAll();
        studentsView.render(list);
    };
    studentsView.onResetProgress = async (email) => {
        await adminController.resetUserProgress(email);
        const list = await balanceService.listAll();
        studentsView.render(list);
    };

    console.log("App initialized. Role:", authService.currentRole());

    // Связываем колбэки
    treeController.onAddNodeRequest = (id) => adminController.openAddModal(id);
    treeController.onEditRequest = (id) => adminController.openEditModal(id);
    treeController.onDeleteRequest = (id) => adminController.deleteNode(id);
    treeController.onRingCreate = () => adminController.createRingFromSelection();
}

main().catch(err => {
    console.error("Bootstrap error:", err);
});