import paths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [paths()],
  test: {
    globals: true,
    // Let browser auth tests mock Electron inside the real PKCE client.
    server: { deps: { inline: ["@better-auth/electron"] } },
  },
});
