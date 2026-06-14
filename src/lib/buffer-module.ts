import { Buffer as BrowserBuffer, INSPECT_MAX_BYTES, SlowBuffer, kMaxLength } from "buffer/index.js";

export const Buffer = BrowserBuffer;
export { INSPECT_MAX_BYTES, SlowBuffer, kMaxLength };

const bufferModule = {
  Buffer: BrowserBuffer,
  INSPECT_MAX_BYTES,
  SlowBuffer,
  kMaxLength,
};

export default bufferModule;