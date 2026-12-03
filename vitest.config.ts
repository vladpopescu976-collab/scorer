import path from "node:path";
import { defineConfig } from "vitest/config";

// Testele logicii din src/lib (prețuri, split the bill, ore și zile, moderare).
// Rulează cu: npm test
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
