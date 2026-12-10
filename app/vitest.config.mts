import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts", "components/**/*.test.ts"],
    testTimeout: 10000,
  },
  resolve: {
    alias: {
      "@": root,
      "server-only": path.resolve(root, "lib/test/server-only-stub.ts"),
    },
  },
});
