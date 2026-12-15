import { defineConfig } from "vitest/config";

// Game tests play whole games with the real search bots, which take seconds per game.
export default defineConfig({ test: { testTimeout: 300_000, hookTimeout: 300_000 } });
