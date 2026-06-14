// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { nodePolyfills } from "vite-plugin-node-polyfills";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    // bitcoinjs-lib is CommonJS and calls `require("buffer").Buffer.alloc(...)`
    // at module initialization. Vite's default browser shim can resolve that
    // require to an object with no `Buffer`, so install the actual browser Buffer
    // polyfill at both dependency-scan and production-bundle time.
    plugins: [
      nodePolyfills({
        include: ["buffer"],
        globals: {
          Buffer: true,
          global: true,
          process: false,
        },
        protocolImports: true,
      }),
    ],
  },
});
