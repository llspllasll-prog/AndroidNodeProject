test git graph 2
# Programming Skill Tree

Визуальный редактор графа навыков программирования. Позволяет строить дерево тем, отслеживать прогресс и управлять доступом студентов через систему очков.

## Возможности

- Граф навыков с нодами разных типов (`small`, `skill`, `fork`, `boss`) и связями
- Статусы нод: `locked` / `available` / `mastered`
- Роли: гость, студент, администратор
- Очки: студент тратит очко на открытие ноды, админ начисляет вручную
- Синхронизация через Supabase (auth + таблицы + RPC), с fallback на `localStorage`
- Редактор нод и колец, перетаскивание, зум, панорама
- Тёмная и светлая темы
- Поиск по заголовку и ID
- Мобильная версия (жесты, выезжающая панель)

## Технологии

- Чистый JavaScript (ES-модули)
- SVG для рендера графа
- CSS-переменные для тем
- [Supabase](https://supabase.com/) — backend (PostgreSQL, Auth, RPC)
- JSDoc + `// @ts-check` для типов
- Vitest для тестов

Сборщик не используется — проект запускается как статические файлы.

## Запуск локально

```bash
git clone https://github.com/llspllasll-prog/AndroidNodeProject.git
cd AndroidNodeProject
python -m http.server 8000
# открыть http://localhost:8000
```

> ES-модули не работают через `file://` — нужен HTTP-сервер.

## Настройка Supabase

1. Создать проект на [supabase.com](https://supabase.com/)
2. Применить схему БД (таблицы `nodes`, `rings`, `progress`, `profile_balance`)
3. Создать RPC-функции: `is_admin`, `open_node`, `students_balances`, `admin_add_points`
4. Включить Anonymous Sign-Ins (Authentication → Providers)
5. Указать `SUPABASE_URL` и `SUPABASE_KEY` в коде

`publishable`-ключ безопасно хранить в клиенте. `service_role` — никогда.

## Структура

```
.
├── index.html      # разметка, панели, модалки
├── app.js          # вся логика (будет разбита на слои)
├── styles.css      # темы и стили
└── README.md
```

В планах — разбить `app.js` на слои: `domain/`, `repositories/`, `services/`, `store/`, `controllers/`, `views/`.

## Разработка

- `main` — стабильная версия, работает на GitHub Pages
- Ветки `refactor/<тема>` — для крупных изменений
- Коммиты в стиле [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `refactor:`, `docs:`, `test:`
- Импорты — относительные, с суффиксом `.js` (`import { Tree } from './domain/Tree.js'`)

## Деплой на GitHub Pages

1. Settings → Pages → Source: `main`, папка `/`
2. Сайт доступен по адресу `https://llspllasll-prog.github.io/AndroidNodeProject/`
3. После пуша в `main` Pages пересобирается автоматически

**Важно:** на GitHub Pages сайт живёт в подпапке `/AndroidNodeProject/`, поэтому все `import` должны быть относительными, а не начинаться с `/`.