// Must be imported BEFORE bitcoinjs-lib or any dep that touches Buffer at module scope.
import { Buffer as BrowserBuffer } from "buffer/";

export const Buffer = BrowserBuffer as unknown as BufferConstructor;

const g = globalThis as { Buffer?: typeof Buffer; global?: unknown };
if (!g.Buffer) g.Buffer = Buffer;
if (!g.global) g.global = globalThis;
