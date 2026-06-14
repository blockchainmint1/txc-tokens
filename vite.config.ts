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
    plugins: [
      // bitcoinjs-lib / ecpair reference the bare `Buffer` global and Node's
      // `process`. This polyfill shims them for the browser bundle so calls
      // like `Buffer.alloc(...)` resolve correctly.
      {
        // Only polyfill in the client build — SSR/Worker runtime has real
        // node:buffer and the polyfill plugin breaks node:* imports there.
        ...nodePolyfills({
          include: ["buffer", "process"],
          globals: { Buffer: true, process: true, global: true },
          protocolImports: false,
        }),
        applyToEnvironment: (env: { name: string }) => env.name === "client",
      },
    ],
  },
});
