import * as bufferShim from "vite-plugin-node-polyfills/shims/buffer";

export * from "vite-plugin-node-polyfills/shims/buffer";

export const Buffer = bufferShim.Buffer ?? bufferShim.default;

const bufferModule = {
  ...bufferShim,
  Buffer,
};

export default bufferModule;