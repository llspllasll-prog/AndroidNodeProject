// vitest.config.js
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // happy-dom эмулирует браузерное окружение (localStorage, document, window)
    // в Node.js, чтобы тесты репозиториев работали без реального браузера.
    environment: "happy-dom",
  },
});