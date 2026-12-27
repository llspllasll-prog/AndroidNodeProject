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
import { TreeController } from "./controllers/TreeController.js";

/**
 * Bootstrap: собирает все слои вместе и запускает приложение.
 */
async function main() {
    // 1. Supabase (или null, если библиотека не загрузилась)
    const supa = createSupabaseClient();

    // 2. Репозитории: если Supabase есть — используем его, иначе Local
    //    (пока для простоты: если supa есть, берём Supabase-репозитории;
    //     после логина гостя можно будет переключать, но это следующий шаг)
    const useSupabase = !!supa;

    const nodeRepo = useSupabase
        ? new SupabaseNodeRepository(supa)
        : new LocalNodeRepository();
    const ringRepo = useSupabase
        ? new SupabaseRingRepository(supa)
        : new LocalRingRepository();
    const progressRepo = useSupabase
        ? new SupabaseProgressRepository(supa)
        : new LocalProgressRepository();
    const balanceRepo = useSupabase
        ? new SupabaseBalanceRepository(supa)
        : new LocalBalanceRepository();
    const authRepo = useSupabase
        ? new SupabaseAuthRepository(supa)
        : new LocalAuthRepository();

    // 3. Сервисы
    const authService = new AuthService(authRepo);
    const balanceService = new BalanceService({ balanceRepo, authService });
    const treeService = new TreeService({
        nodeRepo,
        ringRepo,
        progressRepo,
        authService,
    });
    const progressService = new ProgressService({
        authService,
        treeService,
        balanceService,
    });

    // 4. Сторы
    const authStore = new AuthStore();
    const treeStore = new TreeStore();

    // 5. View
    const svgEl = document.getElementById("tree");
    const wrapEl = document.getElementById("wrap");

    if (!svgEl || !wrapEl) {
        throw new Error("Не найдены элементы #tree или #wrap в index.html");
    }

    const svg = /** @type {any} */ (document.getElementById("tree"));
    const wrap = /** @type {any} */ (document.getElementById("wrap"));
    const treeView = new TreeView({
        svg,
        wrap,
        theme: getThemeColors,
    });

    // 6. Controller
    const treeController = new TreeController({
        progressService,
        treeService,
        authService,
        treeStore,
        treeView,
    });

    // 7. Инициализация: авторизация
    await authService.init();
    authStore.setUser(authService.user, authService.currentRole());

    // 8. Загрузка дерева
    const testNodes = await nodeRepo.loadAll();
    console.log("TEST nodes from repo:", testNodes.length, testNodes[0]);
    const tree = await treeService.load();
    console.log("tree:", tree);
    console.log("allNodes type:", typeof tree.allNodes);
    treeStore.setTree(tree);

    // 9. Баланс
    await balanceService.reload();
    authStore.setPoints(balanceService.points);

    // 10. Первичная отрисовка (подписка на Store уже вызовет render,
    //     но на всякий случай — явно)
    treeView.render(tree, treeStore.getSelected());

    console.log("App initialized. Role:", authService.currentRole());
}

main().catch(err => {
    console.error("Bootstrap error:", err);
});