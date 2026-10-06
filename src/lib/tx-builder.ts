// Client-side TEXITcoin transaction builder for Omni Class-C transactions.
// WIF stays in this module — never leaves the browser.
//
// Layout of every Omni tx we build (3 outputs in this exact order):
//   1. OP_RETURN  "omni" + payload      0 sat
//   2. P2PKH dust to recipient           10,000 sat
//   3. P2PKH change back to issuer       remainder
import { Buffer } from "./buffer-polyfill";
// NOTE: bitcoinjs-message is intentionally NOT imported at module scope —
// it throws during init in the browser bundle and breaks unrelated React
// components (Radix Select/Switch handlers stop attaching). Lazy-load it
// inside signMessageWithWif() below.

import { TXC, TXC_DUST_SATS, OMNI_MAGIC } from "./txc-network";
import type { EsploraUtxo } from "./omni.functions";
import { isLikelyTxcAddress } from "./address";
import { decodeTxcWif, TXC_WIF_ERROR } from "./wif";
export { isLikelyTxcAddress } from "./address";

// Some Buffer-based libs blow up under strict ESM without a global. Safe no-op
// in environments where Buffer is already global.
if (typeof globalThis !== "undefined" && typeof window !== "undefined") {
  (globalThis as { Buffer: typeof Buffer }).Buffer = Buffer;
} else if (typeof globalThis !== "undefined" && !(globalThis as { Buffer?: unknown }).Buffer) {
  (globalThis as { Buffer: typeof Buffer }).Buffer = Buffer;
}

type BitcoinModule = typeof import("bitcoinjs-lib");
type ECPairApi = import("ecpair").ECPairAPI;

let txDepsPromise: Promise<{ bitcoin: BitcoinModule; ECPair: ECPairApi }> | undefined;

async function loadTxDeps() {
  txDepsPromise ??= (async () => {
    if (typeof globalThis !== "undefined" && typeof window !== "undefined") {
      (globalThis as { Buffer: typeof Buffer }).Buffer = Buffer;
    }
    const moduleKeys = (value: unknown) =>
      value && typeof value === "object" ? Object.keys(value).slice(0, 10) : [];
    console.log("[tx-builder] loadTxDeps start", {
      bufferAlloc: typeof (Buffer as unknown as { alloc?: unknown })?.alloc,
      globalBufferAlloc:
        typeof (globalThis as { Buffer?: { alloc?: unknown } }).Buffer?.alloc,
    });
    try {
      const [bitcoin, ecpair, secp] = await Promise.all([
        import("bitcoinjs-lib").then((m) => {
          console.log("[tx-builder] bitcoinjs-lib loaded", moduleKeys(m));
          return m;
        }),
        import("ecpair").then((m) => {
          console.log("[tx-builder] ecpair loaded", moduleKeys(m));
          return m;
        }),
        import("@bitcoinerlab/secp256k1").then((m) => {
          console.log("[tx-builder] secp256k1 loaded", moduleKeys(m));
          return m;
        }),
      ]);
      const { ECPairFactory } = ecpair;
      console.log("[tx-builder] building ECPair factory");
      const secpApi = ("default" in secp && secp.default ? secp.default : secp) as Parameters<
        typeof ECPairFactory
      >[0];
      const ECPair = ECPairFactory(secpApi);
      console.log("[tx-builder] loadTxDeps done");
      return { bitcoin, ECPair };
    } catch (e) {
      console.error("[tx-builder] loadTxDeps FAILED", e);
      throw e;
    }
  })();
  return txDepsPromise;
}

export type BuiltTx = { rawHex: string; txid: string; feeSats: number };

function keyPairFromTxcWif(ECPair: ECPairApi, wif: string) {
  try {
    const decoded = decodeTxcWif(wif);
    return ECPair.fromPrivateKey(Buffer.from(decoded.privateKey), {
      compressed: decoded.compressed,
      network: TXC,
    });
  } catch {
    throw new Error(TXC_WIF_ERROR);
  }
}

export async function deriveAddressFromWif(wif: string): Promise<string> {
  const { bitcoin, ECPair } = await loadTxDeps();
  const keyPair = keyPairFromTxcWif(ECPair, wif);
  const pubkeyBuf = Buffer.from(keyPair.publicKey);
  const { address } = bitcoin.payments.p2pkh({
    pubkey: pubkeyBuf,
    network: TXC,
  });
  if (!address) throw new Error("Failed to derive address from WIF");
  return address;
}

/**
 * Sign a UTF-8 message with the WIF using the TEXITcoin message-signing scheme.
 * Returns a base64 signature compatible with bitcoinjs-message.verify on the server.
 */
export async function signMessageWithWif(wif: string, message: string): Promise<string> {
  const { ECPair } = await loadTxDeps();
  const bitcoinMessage = await import("bitcoinjs-message");
  const keyPair = keyPairFromTxcWif(ECPair, wif);
  if (!keyPair.privateKey) throw new Error("WIF has no private key");
  const sig = bitcoinMessage.sign(
    message,
    Buffer.from(keyPair.privateKey),
    keyPair.compressed,
    TXC.messagePrefix,
  );
  return sig.toString("base64");
}

export type BuildArgs = {
  wif: string;
  payloadHex: string;
  utxos: EsploraUtxo[];
  /** Raw tx hex for each input (Esplora gives txid only — we need full tx for nonWitnessUtxo). */
  rawTxByTxid: Record<string, string>;
  /** If omitted, recipient = issuer address (for mint / burn). */
  recipientAddress?: string;
  feeRateSatPerVb: number;
  /**
   * Send To Many mode: one dust output per address (vouts 0..n-1), then one
   * OP_RETURN per payload chunk, then change. Overrides payloadHex/recipientAddress.
   */
  multi?: { recipients: string[]; payloadChunksHex: string[] };
};

/**
 * Build, sign, and serialize an Omni Class-C tx. Returns raw hex ready for
 * broadcast.
 */
export async function buildOmniTx({
  wif,
  payloadHex,
  utxos,
  rawTxByTxid,
  recipientAddress,
  feeRateSatPerVb,
  multi,
}: BuildArgs): Promise<BuiltTx> {
  const { bitcoin, ECPair } = await loadTxDeps();
  if (utxos.length === 0) throw new Error("Issuer address has no spendable UTXOs");

  const keyPair = keyPairFromTxcWif(ECPair, wif);
  const pubkey = Buffer.from(keyPair.publicKey);
  const { address: issuer, output: issuerScript } = bitcoin.payments.p2pkh({
    pubkey,
    network: TXC,
  });
  if (!issuer || !issuerScript) throw new Error("Could not derive issuer P2PKH from WIF");

  const recipients = multi
    ? multi.recipients.map((r) => r.trim())
    : [recipientAddress?.trim() || issuer];
  for (const r of recipients) {
    if (!isLikelyTxcAddress(r)) throw new Error(`Recipient ${r} is not a valid TXC address`);
  }

  // OP_RETURN payload(s) — "omni" magic + payload hex, nothing else prepended.
  const chunks = multi ? multi.payloadChunksHex : [payloadHex];
  const opReturnScripts = chunks.map((c) => {
    const data = Buffer.concat([Buffer.from(OMNI_MAGIC, "ascii"), Buffer.from(c, "hex")]);
    if (data.length > 80) {
      throw new Error(
        `OP_RETURN payload is ${data.length} bytes (max 80). Shorten the memo / grant data.`,
      );
    }
    const script = bitcoin.payments.embed({ data: [data] }).output;
    if (!script) throw new Error("Failed to build OP_RETURN script");
    return { script, bytes: data.length };
  });

  // Sort UTXOs: confirmed first, largest first within each group (greedy).
  const sorted = [...utxos].sort((a, b) => {
    const ac = a.status.confirmed ? 1 : 0;
    const bc = b.status.confirmed ? 1 : 0;
    if (ac !== bc) return bc - ac;
    return b.value - a.value;
  });

  // Rough vsize for P2PKH: 10 overhead + 148/input + 34/P2PKH output + OP_RETURNs.
  const dustTotal = TXC_DUST_SATS * recipients.length;
  const opReturnVbytes = opReturnScripts.reduce((s, o) => s + 12 + o.bytes, 0);
  const baseVbytes = 10 + 34 * (recipients.length + 1) + opReturnVbytes;
  const chosen: EsploraUtxo[] = [];
  let inputSats = 0;
  let feeSats = 0;
  let needed = 0;
  for (const u of sorted) {
    chosen.push(u);
    inputSats += u.value;
    const vbytes = baseVbytes + 148 * chosen.length;
    feeSats = Math.ceil(vbytes * feeRateSatPerVb);
    needed = dustTotal + feeSats;
    if (inputSats >= needed) break;
  }
  if (inputSats < needed) {
    throw new Error(
      `Not enough funds. Need ${needed} sats (dust ${dustTotal} + fee ${feeSats}); have ${inputSats}.`,
    );
  }
  const changeSats = inputSats - dustTotal - feeSats;

  const psbt = new bitcoin.Psbt({ network: TXC });
  for (const u of chosen) {
    const rawHex = rawTxByTxid[u.txid];
    if (!rawHex) throw new Error(`Missing raw tx for input ${u.txid}`);
    psbt.addInput({
      hash: u.txid,
      index: u.vout,
      nonWitnessUtxo: Buffer.from(rawHex, "hex"),
    });
  }
  if (multi) {
    // Receivers are referenced by output index, so dust comes first.
    for (const r of recipients) psbt.addOutput({ address: r, value: TXC_DUST_SATS });
    for (const o of opReturnScripts) psbt.addOutput({ script: o.script, value: 0 });
  } else {
    psbt.addOutput({ script: opReturnScripts[0].script, value: 0 });
    psbt.addOutput({ address: recipients[0], value: TXC_DUST_SATS });
  }
  // If change is below dust, fold it into the fee (avoids a "dust change" reject).
  if (changeSats >= TXC_DUST_SATS) {
    psbt.addOutput({ address: issuer, value: changeSats });
  } else {
    feeSats += changeSats;
  }

  const signer = {
    publicKey: pubkey,
    sign: (hash: Uint8Array) => Buffer.from(keyPair.sign(hash)),
  };
  for (let i = 0; i < chosen.length; i++) psbt.signInput(i, signer);
  psbt.finalizeAllInputs();

  const tx = psbt.extractTransaction();
  return { rawHex: tx.toHex(), txid: tx.getId(), feeSats };
}
