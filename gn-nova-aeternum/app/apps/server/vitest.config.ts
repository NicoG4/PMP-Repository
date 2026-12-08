import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Chaque fichier de test travaille dans son propre schéma PostgreSQL.
    fileParallelism: true,
  },
});
