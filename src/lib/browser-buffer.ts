// The shim package exports runtime ESM correctly, but its subpath types are not
// exposed through package.json `exports`, so keep this adapter intentionally
// small and untyped.
// @ts-ignore - runtime subpath export exists; package typings are incomplete.
import * as bufferShim from "vite-plugin-node-polyfills/shims/buffer";

export const Buffer = bufferShim.Buffer ?? bufferShim.default;

const bufferModule = {
  ...bufferShim,
  Buffer,
};

export default bufferModule;