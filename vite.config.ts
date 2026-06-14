// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { fileURLToPath } from "node:url";

const browserBufferPath = fileURLToPath(new URL("./node_modules/buffer/index.js", import.meta.url));

function bitcoinjsBrowserBufferPlugin() {
  const bitcoinjsBufferRequireRE = /const buffer_1 = require\(['"]buffer['"]\);/g;
  return {
    name: "bitcoinjs-browser-buffer",
    enforce: "pre" as const,
    transform(code: string, id: string) {
      if (!id.includes("/node_modules/bitcoinjs-lib/src/")) return null;
      if (!bitcoinjsBufferRequireRE.test(code)) return null;
      bitcoinjsBufferRequireRE.lastIndex = 0;
      return {
        code: code.replace(
          bitcoinjsBufferRequireRE,
          "const buffer_1 = { Buffer: globalThis.Buffer };",
        ),
        map: null,
      };
    },
  };
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    // bitcoinjs-lib is CommonJS and calls `require("buffer").Buffer.alloc(...)`
    // at module initialization. Point that require at the real browser CJS
    // buffer package so CommonJS interop returns `{ Buffer }`, not an empty ESM
    // adapter namespace.
    plugins: [bitcoinjsBrowserBufferPlugin()],
    resolve: {
      alias: [{ find: /^buffer\/?$/, replacement: browserBufferPath }],
    },
  },
});
