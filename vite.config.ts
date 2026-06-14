// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    // Buffer is installed and imported explicitly in src/lib/buffer-polyfill.ts.
    // Avoid vite-plugin-node-polyfills here: its production/Rolldown shim is the
    // source of the missing-export build failure in the server bundle.
    plugins: [],
    resolve: {
      alias: {
        "buffer/": "buffer/",
        buffer: "/src/lib/buffer-module.ts",
      },
    },
  },
});
