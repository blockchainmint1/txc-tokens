// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const browserBuffer = require.resolve("buffer/index.js");

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    plugins: [
      // bitcoinjs-lib needs the browser Buffer package in the client bundle.
      // Keep this alias client-only so SSR/Worker builds keep real node:buffer.
      {
        name: "client-buffer-alias",
        configEnvironment(name: string) {
          if (name !== "client") return;
          return {
            resolve: {
              alias: [
                { find: /^buffer$/, replacement: browserBuffer },
                { find: /^buffer\/$/, replacement: browserBuffer },
                { find: /^node:buffer$/, replacement: browserBuffer },
              ],
            },
          };
        },
      },
    ],
  },
});
