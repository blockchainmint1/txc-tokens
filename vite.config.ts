// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const browserBufferPath = require.resolve("buffer/");

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    // Point bitcoinjs-lib's `require("buffer")` at the real browser Buffer package.
    // A local shim alias compiles to an empty module in the production chunk, causing
    // bitcoinjs-lib/src/types.js to crash at `Buffer.alloc(...)`.
    plugins: [],
    resolve: {
      alias: {
        buffer: browserBufferPath,
        "buffer/": browserBufferPath,
      },
    },
  },
});
