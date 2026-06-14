// TEXITcoin network parameters for bitcoinjs-lib.
// Source: tokens.texitcoin.org spec / TEXITcoin.org build docs.
// Client-safe — no secrets here.
import type { Network } from "bitcoinjs-lib";

export const TXC: Network = {
  messagePrefix: "\x19Texitcoin Signed Message:\n",
  // SegWit not active on mainnet — but bitcoinjs-lib's Network type requires
  // a string. Encoding to bech32 will throw if anyone tries, which is correct.
  bech32: "txc",
  bip32: { public: 0x0488b21e, private: 0x0488ade4 },
  pubKeyHash: 0x42, // T... addresses
  scriptHash: 0x32, // M... addresses
  wif: 0xc1, // V... WIF prefix
};

// TXC mempool rejects anything below 10,000 sats as dust.
export const TXC_DUST_SATS = 10_000;

// Reasonable default fee for confirming within a half hour.
export const DEFAULT_FEE_RATE_SAT_PER_VB = 5;

// Public Esplora API (mempool.space-compatible). No auth required.
export const ESPLORA_BASE = "https://mempool.texitcoin.org/api";

export const OMNI_MAGIC = "omni"; // 4 ASCII bytes — nothing else prepended.
