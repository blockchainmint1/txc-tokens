// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { fileURLToPath } from "node:url";

const browserBufferPath = fileURLToPath(new URL("./src/lib/browser-buffer.ts", import.meta.url));

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    // bitcoinjs-lib is CommonJS and calls `require("buffer").Buffer.alloc(...)`
    // at module initialization. Alias only the bare browser `buffer` import to
    // an ESM adapter with a real named `Buffer` export; avoid production-time
    // global injection, which breaks the Rolldown build.
    plugins: [],
    resolve: {
      alias: [{ find: /^buffer\/?$/, replacement: browserBufferPath }],
    },
  },
});
