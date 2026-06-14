import bs58check from "bs58check";

/** Confirm that a base58check string looks like a TXC P2PKH address. */
export function isLikelyTxcAddress(addr: string): boolean {
  try {
    const decoded = bs58check.decode(addr.trim());
    return decoded.length === 21 && (decoded[0] === 0x42 || decoded[0] === 0x32);
  } catch {
    return false;
  }
}
