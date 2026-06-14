// Must be imported BEFORE bitcoinjs-lib or any dep that touches Buffer at module scope.
// @ts-expect-error - the package exports this ESM shim but does not publish a matching declaration path.
import { Buffer as BrowserBuffer } from "vite-plugin-node-polyfills/shims/buffer";

export const Buffer = BrowserBuffer as unknown as BufferConstructor;

const g = globalThis as { Buffer?: typeof Buffer; global?: unknown };
const globalBuffer = g.Buffer as unknown as Partial<BufferConstructor> | undefined;
const hasUsableGlobalBuffer =
  typeof globalBuffer?.alloc === "function" &&
  typeof globalBuffer?.allocUnsafe === "function" &&
  typeof globalBuffer?.from === "function" &&
  typeof globalBuffer?.concat === "function" &&
  typeof globalBuffer?.isBuffer === "function";

if (typeof window !== "undefined" || !hasUsableGlobalBuffer) g.Buffer = Buffer;
if (!g.global) g.global = globalThis;

// Logging so we can diagnose missing-method issues in production.
if (typeof window !== "undefined") {
  const browserBufferKeys =
    BrowserBuffer && typeof BrowserBuffer === "object"
      ? Object.keys(BrowserBuffer as object).slice(0, 20)
      : [];
  // eslint-disable-next-line no-console
  console.log("[buffer-polyfill] loaded", {
    hasBuffer: typeof Buffer,
    hasAlloc: typeof (Buffer as unknown as { alloc?: unknown })?.alloc,
    hasFrom: typeof (Buffer as unknown as { from?: unknown })?.from,
    globalBuffer: typeof (globalThis as { Buffer?: unknown }).Buffer,
    globalBufferAlloc:
      typeof (globalThis as { Buffer?: { alloc?: unknown } }).Buffer?.alloc,
    bufferKeys: browserBufferKeys,
  });
}
