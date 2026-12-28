import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/dist/**"],
    // ESLint's cold start can exceed the 5 s default while the PostgreSQL container boots in parallel.
    testTimeout: 15_000,
    // Stopping several PostgreSQL containers at once can exceed the 10 s default of afterAll hooks.
    hookTimeout: 30_000,
  },
});
