// Omni "Send To Many" (tx type 7) helpers — pure, browser-safe.
//
// Tx layout: vouts 0..n-1 = dust to each recipient, then the payload chained
// across as many OP_RETURN outputs as needed (each starting with "omni"),
// then change. Receivers are referenced in the payload by output index.
import { isLikelyTxcAddress } from "./address";

export const STM_MAX_RECEIVERS = 255;
const CHUNK_BYTES = 80 - 4; // 80-byte OP_RETURN minus the "omni" marker

export type StmRecipient = { address: string; amount: string };

/** Parse "addr amount" lines, pairs on one line, or JSON {addr: amount}. */
export function parseRecipients(text: string): { rows: StmRecipient[]; errors: string[] } {
  const errors: string[] = [];
  const rows: StmRecipient[] = [];
  const trimmed = text.trim();
  if (!trimmed) return { rows, errors };

  const jsonStart = trimmed.indexOf("{");
  if (jsonStart >= 0) {
    try {
      const obj = JSON.parse(trimmed.slice(jsonStart, trimmed.lastIndexOf("}") + 1)) as Record<
        string,
        unknown
      >;
      for (const [address, amount] of Object.entries(obj)) {
        rows.push({ address: address.trim(), amount: String(amount).trim() });
      }
    } catch {
      errors.push("Couldn't read the JSON list.");
      return { rows, errors };
    }
  } else {
    const tokens = trimmed
      .split(/\n/)
      .map((l) => l.replace(/#.*$/, ""))
      .join(" ")
      .split(/[\s,;]+/)
      .filter(Boolean);
    if (tokens[0] && /^(send|sendmany|sendtomany|omni_send)$/i.test(tokens[0])) tokens.shift();
    if (tokens.length % 2 !== 0) errors.push("Each address needs an amount after it.");
    for (let i = 0; i + 1 < tokens.length; i += 2) {
      rows.push({ address: tokens[i], amount: tokens[i + 1] });
    }
  }

  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const n = i + 1;
    if (!isLikelyTxcAddress(r.address)) errors.push(`Line ${n}: "${r.address}" isn't a TEXITcoin address.`);
    if (!/^\d+(\.\d{1,8})?$/.test(r.amount) || Number(r.amount) <= 0)
      errors.push(`Line ${n}: "${r.amount}" isn't a valid amount.`);
    if (seen.has(r.address)) errors.push(`Line ${n}: ${r.address} is listed twice.`);
    seen.add(r.address);
  });
  if (rows.length > STM_MAX_RECEIVERS)
    errors.push(`Max ${STM_MAX_RECEIVERS} recipients per transaction (you have ${rows.length}).`);
  return { rows, errors };
}

/** Convert a decimal string to integer Omni units. */
export function toOmniUnits(amount: string, divisible: boolean): bigint {
  const [whole, frac = ""] = amount.trim().split(".");
  if (!divisible) {
    if (frac.replace(/0/g, "")) throw new Error(`${amount}: this token has no decimals.`);
    return BigInt(whole);
  }
  return BigInt(whole) * 100_000_000n + BigInt((frac + "00000000").slice(0, 8));
}

export function formatUnits(units: bigint, divisible: boolean): string {
  if (!divisible) return units.toString();
  const s = units.toString().padStart(9, "0");
  return `${s.slice(0, -8)}.${s.slice(-8)}`;
}

const hex = (n: bigint | number, bytes: number) => BigInt(n).toString(16).padStart(bytes * 2, "0");

/**
 * Build the Send To Many payload chunks (hex, WITHOUT the "omni" marker —
 * the tx builder prepends it to every OP_RETURN output).
 * Receiver i is paid via output index i.
 */
export function buildSendToManyChunks(
  propertyId: number,
  recipients: StmRecipient[],
  divisible: boolean,
): string[] {
  if (recipients.length === 0 || recipients.length > STM_MAX_RECEIVERS)
    throw new Error(`Send To Many needs 1–${STM_MAX_RECEIVERS} recipients`);
  let packet = hex(0, 2) + hex(7, 2) + hex(propertyId, 4) + hex(recipients.length, 1);
  recipients.forEach((r, i) => {
    packet += hex(i, 1) + hex(toOmniUnits(r.amount, divisible), 8);
  });
  const chunks: string[] = [];
  for (let off = 0; off < packet.length; off += CHUNK_BYTES * 2) {
    chunks.push(packet.slice(off, off + CHUNK_BYTES * 2));
  }
  return chunks;
}
