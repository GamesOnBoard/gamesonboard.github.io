import { resolve } from "node:path";
import { defineConfig } from "vite";
import { seo } from "./seo/plugin";

// Relative base so the built site works on GitHub Pages or Cloudflare Pages
// under any path. One HTML page per game, plus the library at index.html.
export default defineConfig({
  base: "./",
  plugins: [seo()],
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(__dirname, "index.html"),
        checkers: resolve(__dirname, "checkers.html"),
        backgammon: resolve(__dirname, "backgammon.html"),
        morris: resolve(__dirname, "morris.html"),
        ludo: resolve(__dirname, "ludo.html"),
        reversi: resolve(__dirname, "reversi.html"),
        fourrow: resolve(__dirname, "fourrow.html"),
        mancala: resolve(__dirname, "mancala.html"),
        dots: resolve(__dirname, "dots.html"),
        gomoku: resolve(__dirname, "gomoku.html"),
        go: resolve(__dirname, "go.html"),
        halma: resolve(__dirname, "halma.html"),
        hearts: resolve(__dirname, "hearts.html"),
        gin: resolve(__dirname, "gin.html"),
        spades: resolve(__dirname, "spades.html"),
        shogi: resolve(__dirname, "shogi.html"),
        chess: resolve(__dirname, "chess.html"),
        foxgeese: resolve(__dirname, "foxgeese.html"),
        xiangqi: resolve(__dirname, "xiangqi.html"),
        eights: resolve(__dirname, "eights.html"),
        liars: resolve(__dirname, "liars.html"),
        yacht: resolve(__dirname, "yacht.html"),
        dominoes: resolve(__dirname, "dominoes.html"),
        tafl: resolve(__dirname, "tafl.html"),
        ur: resolve(__dirname, "ur.html"),
        hex: resolve(__dirname, "hex.html"),
      },
    },
  },
});
