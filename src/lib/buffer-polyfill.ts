// Must be imported BEFORE bitcoinjs-lib or any dep that touches Buffer at module scope.
import { Buffer } from "buffer/";

const g = globalThis as { Buffer?: typeof Buffer; global?: unknown };
if (!g.Buffer) g.Buffer = Buffer;
if (!g.global) g.global = globalThis;
