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

async function main() {
    // 1. Supabase
    const supa = createSupabaseClient();
    const useSupabase = !!supa;

    // 2. Репозитории
    const nodeRepo = useSupabase ? new SupabaseNodeRepository(supa) : new LocalNodeRepository();
    const ringRepo = useSupabase ? new SupabaseRingRepository(supa) : new LocalRingRepository();
    const progressRepo = useSupabase ? new SupabaseProgressRepository(supa) : new LocalProgressRepository();
    const balanceRepo = useSupabase ? new SupabaseBalanceRepository(supa) : new LocalBalanceRepository();
    const authRepo = useSupabase ? new SupabaseAuthRepository(supa) : new LocalAuthRepository();

    // 3. Сервисы
    const authService = new AuthService(authRepo);
    const balanceService = new BalanceService({ balanceRepo, authService });
    const treeService = new TreeService({ nodeRepo, ringRepo, progressRepo, authService });
    const progressService = new ProgressService({ authService, treeService, balanceService });

    // 4. Сторы
    const authStore = new AuthStore();
    const treeStore = new TreeStore();

    // 5. Views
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

    // 6. Controllers
    const treeController = new TreeController({
        progressService,
        treeService,
        authService,
        treeStore,
        treeView,
        tooltipView,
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

    // Связываем: двойной клик по ноде → AdminController.openEditModal
    treeController.onEditRequest = (id) => adminController.openEditModal(id);

    // 7. Инициализация
    await authController.init();
    await balanceService.reload();
    authStore.setPoints(balanceService.points);

    // 8. Загрузка дерева
    const tree = await treeService.load();
    treeStore.setTree(tree);

    // 9. Тултип: не скрывать, когда курсор на нём
    tooltipView.el.addEventListener("mouseenter", () => tooltipView.cancelHide());
    tooltipView.el.addEventListener("mouseleave", () => tooltipView.scheduleHide());

    // 10. Тема
    const btnTheme = document.getElementById("btn-theme");
    function applyTheme(theme) {
        document.body.classList.remove("theme-dark", "theme-light");
        document.body.classList.add(theme === "light" ? "theme-light" : "theme-dark");
        try { localStorage.setItem("prog_tree_theme", theme); } catch (e) { }
        controlsView.renderThemeButton(theme);
        // перерисовать граф с новыми цветами
        const t = treeStore.getTree();
        treeView.render(t, treeStore.getSelected());
    }
    let currentTheme = "dark";
    try {
        const saved = localStorage.getItem("prog_tree_theme");
        if (saved === "light" || saved === "dark") currentTheme = saved;
    } catch (e) { }
    applyTheme(currentTheme);
    controlsView.onThemeClick = () => {
        currentTheme = currentTheme === "light" ? "dark" : "light";
        applyTheme(currentTheme);
    };

    // 11. Поиск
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
    };

    // 12. Студенты
    studentsView.onAddPoints = async (email, delta) => {
        await adminController.addPoints(email, delta);
        const list = await balanceService.listAll();
        studentsView.render(list);
    };

    console.log("App initialized. Role:", authService.currentRole());
}

main().catch(err => {
    console.error("Bootstrap error:", err);
});