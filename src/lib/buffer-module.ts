import { Buffer as BrowserBuffer } from "buffer/index.js";

export const Buffer = BrowserBuffer;
export const INSPECT_MAX_BYTES = 50;
export const SlowBuffer = BrowserBuffer.allocUnsafeSlow;
export const kMaxLength = 0x7fffffff;

const bufferModule = {
  Buffer: BrowserBuffer,
  INSPECT_MAX_BYTES,
  SlowBuffer,
  kMaxLength,
};

export default bufferModule;