// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { fileURLToPath } from "node:url";

const browserBufferShim = fileURLToPath(
  new URL("./node_modules/vite-plugin-node-polyfills/shims/buffer/dist/index.js", import.meta.url),
);

function safeBufferBrowserPlugin() {
  const bitcoinjsBufferRequireRE = /const buffer_1 = require\(['"]buffer['"]\);/g;
  return {
    name: "safe-buffer-browser-shim",
    enforce: "pre" as const,
    transform(code: string, id: string) {
      if (id.includes("/node_modules/bitcoinjs-lib/src/")) {
        if (!bitcoinjsBufferRequireRE.test(code)) return null;
        bitcoinjsBufferRequireRE.lastIndex = 0;
        return {
          code: code.replace(
            bitcoinjsBufferRequireRE,
            "const buffer_1 = { Buffer: globalThis.Buffer };",
          ),
          map: null,
        };
      }

      if (!id.endsWith("/node_modules/safe-buffer/index.js")) return null;
      return {
        code: code.replace(
          /var buffer = require\(['"]buffer['"]\)/,
          "var buffer = { Buffer: globalThis.Buffer, SlowBuffer: globalThis.Buffer }",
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
    // All transaction libraries must resolve Node's `buffer` builtin to a real
    // browser ESM shim. Without this, the production bundle can hand CommonJS
    // deps an empty builtin stub, so `require("buffer").Buffer.alloc` crashes.
    resolve: {
      alias: [
        { find: /^buffer\/?$/, replacement: browserBufferShim },
        { find: /^node:buffer$/, replacement: browserBufferShim },
      ],
    },
    plugins: [safeBufferBrowserPlugin()],
  },
});
