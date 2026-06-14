import bs58check from "bs58check";

import { TXC } from "./txc-network";

export const TXC_WIF_ERROR =
  "Invalid WIF — check that you pasted the full TEXITcoin private key (starts with 'V', usually 52 chars).";

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]+$/;

export type DecodedTxcWif = {
  version: number;
  privateKey: Uint8Array;
  compressed: boolean;
};

export function decodeTxcWif(wif: string): DecodedTxcWif {
  const value = wif.trim();
  if (!value || !BASE58_RE.test(value)) throw new Error(TXC_WIF_ERROR);

  let decoded: Uint8Array;
  try {
    decoded = bs58check.decode(value);
  } catch {
    throw new Error(TXC_WIF_ERROR);
  }

  if (decoded[0] !== TXC.wif) throw new Error(TXC_WIF_ERROR);

  if (decoded.length === 33) {
    return { version: decoded[0], privateKey: decoded.slice(1, 33), compressed: false };
  }

  if (decoded.length === 34 && decoded[33] === 0x01) {
    return { version: decoded[0], privateKey: decoded.slice(1, 33), compressed: true };
  }

  throw new Error(TXC_WIF_ERROR);
}

export function assertTxcWif(wif: string): string {
  const value = wif.trim();
  decodeTxcWif(value);
  return value;
}

export function isValidTxcWif(wif: string): boolean {
  try {
    decodeTxcWif(wif);
    return true;
  } catch {
    return false;
  }
}