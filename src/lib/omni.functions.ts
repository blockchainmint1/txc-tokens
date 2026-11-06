import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Internal helpers — invoked only inside .handler() bodies so secrets and the
// Esplora base URL stay out of the client bundle.
// ---------------------------------------------------------------------------

class RpcError extends Error {
  code?: number;
  constructor(message: string, code?: number) {
    super(message);
    this.code = code;
  }
}

async function rpc<T = unknown>(
  method: string,
  params: unknown[] = [],
  opts?: { wallet?: string },
): Promise<T> {
  const base = process.env.TXC_RPC_ADDRESS;
  const user = process.env.TXC_RPC_USER;
  const pass = process.env.TXC_RPC_PASSWORD;
  if (!base || !user || !pass) {
    throw new Error("TXC RPC credentials not configured");
  }
  // Some Omni RPCs (omni_gettransaction, omni_listtransactions) are wallet
  // RPCs and must be requested through a /wallet/<name> URI path.
  const url =
    opts?.wallet && !base.includes("/wallet/")
      ? `${base.replace(/\/$/, "")}/wallet/${opts.wallet}`
      : base;
  const auth = Buffer.from(`${user}:${pass}`).toString("base64");
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Basic ${auth}`,
    },
    body: JSON.stringify({ jsonrpc: "1.0", id: "x", method, params }),
  });
  // Bitcoin/Omni Core answer RPC-level errors with HTTP 500 + a JSON body,
  // so parse the body before looking at the status.
  const text = await res.text().catch(() => "");
  let json: { result?: T; error?: { message: string; code?: number } | null } | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  if (json?.error) {
    console.error(`[rpc] ${method} error`, json.error);
    throw new RpcError(json.error.message, json.error.code);
  }
  if (!res.ok || !json) {
    console.error(`[rpc] ${method} HTTP ${res.status}`, text.slice(0, 200));
    throw new RpcError("The TEXITcoin node is not responding right now. Please try again.");
  }
  return json.result as T;
}

// omni_gettransaction is a wallet RPC; route it through a loaded wallet.
async function omniTx<T = unknown>(txid: string): Promise<T> {
  try {
    return await rpc<T>("omni_gettransaction", [txid], { wallet: "watch" });
  } catch (err) {
    const msg = String(err);
    if (msg.includes("No Omni Layer Protocol transaction")) throw err;
    return await rpc<T>("omni_gettransaction", [txid]);
  }
}

function esploraBase() {
  const base = process.env.TXC_MEMPOOL || "https://mempool.texitcoin.org";
  return `${base.replace(/\/$/, "")}/api`;
}

async function esplora<T>(path: string): Promise<T> {
  const res = await fetch(`${esploraBase()}${path}`);
  if (!res.ok) throw new Error(`Esplora ${path} HTTP ${res.status}`);
  return (await res.json()) as T;
}



// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type OmniProperty = {
  propertyid: number;
  name: string;
  category: string;
  subcategory: string;
  data: string;
  url: string;
  divisible: boolean;
  issuer: string;
  creationtxid: string;
  fixedissuance: boolean;
  managedissuance: boolean;
  freezingenabled?: boolean;
  totaltokens: string;
};

export type OmniBalance = {
  balance: string;
  reserved: string;
  frozen?: string;
};

export type EsploraUtxo = {
  txid: string;
  vout: number;
  value: number;
  status: { confirmed: boolean; block_height?: number };
};

export type EsploraTx = {
  txid: string;
  status: { confirmed: boolean; block_height?: number; block_time?: number };
};

// ---------------------------------------------------------------------------
// Server functions
// ---------------------------------------------------------------------------

/**
 * Fast list: returns cached token metadata from the database. If the cache is
 * empty (first ever request) it falls back to a full node fetch and seeds
 * the table so subsequent loads are instant.
 *
 * Call `refreshTokenCache()` from the client to pick up new properties and
 * updated supply in the background.
 */
export const listTokens = createServerFn({ method: "GET" }).handler(
  async (): Promise<OmniProperty[]> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cached, error } = await supabaseAdmin
      .from("token_cache")
      .select("*")
      .order("property_id", { ascending: true });
    if (error) throw new Error(`token_cache read: ${error.message}`);

    if (cached && cached.length > 0) return cached.map(rowToProperty);

    // Cold cache → fetch everything from the node and seed the table.
    const props = await rpc<Array<{ propertyid: number; name: string }>>("omni_listproperties");
    const userIds = props.filter((p) => p.propertyid > 2).map((p) => p.propertyid);
    const details = await Promise.all(
      userIds.map((id) => rpc<OmniProperty>("omni_getproperty", [id]).catch(() => null)),
    );
    const filtered = details.filter((p): p is OmniProperty => p !== null);
    if (filtered.length > 0) {
      await supabaseAdmin
        .from("token_cache")
        .upsert(filtered.map(propertyToRow), { onConflict: "property_id" });
    }
    return filtered;
  },
);

/**
 * Background refresh: pulls only NEW property ids from the node, plus
 * refreshes `totaltokens` on managed tokens (the only field that can change
 * after issuance). Safe to call after every listTokens.
 */
export const refreshTokenCache = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ added: number; updated: number }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [props, { data: existing }] = await Promise.all([
      rpc<Array<{ propertyid: number; name: string }>>("omni_listproperties"),
      supabaseAdmin.from("token_cache").select("property_id, managedissuance"),
    ]);

    const known = new Set((existing ?? []).map((r) => r.property_id));
    const userIds = props.filter((p) => p.propertyid > 2).map((p) => p.propertyid);
    const newIds = userIds.filter((id) => !known.has(id));
    const managedIds = (existing ?? []).filter((r) => r.managedissuance).map((r) => r.property_id);

    const [newDetails, managedDetails] = await Promise.all([
      Promise.all(newIds.map((id) => rpc<OmniProperty>("omni_getproperty", [id]).catch(() => null))),
      Promise.all(managedIds.map((id) => rpc<OmniProperty>("omni_getproperty", [id]).catch(() => null))),
    ]);

    const rows = [
      ...newDetails.filter((p): p is OmniProperty => p !== null).map(propertyToRow),
      ...managedDetails.filter((p): p is OmniProperty => p !== null).map(propertyToRow),
    ];
    if (rows.length > 0) {
      await supabaseAdmin.from("token_cache").upsert(rows, { onConflict: "property_id" });
    }
    return { added: newDetails.filter(Boolean).length, updated: managedDetails.filter(Boolean).length };
  },
);

type CachedTokenRow = {
  property_id: number;
  name: string;
  category: string;
  subcategory: string;
  data: string;
  url: string;
  divisible: boolean;
  issuer: string;
  creationtxid: string;
  fixedissuance: boolean;
  managedissuance: boolean;
  freezingenabled: boolean | null;
  totaltokens: string;
};

function rowToProperty(r: CachedTokenRow): OmniProperty {
  return {
    propertyid: r.property_id,
    name: r.name,
    category: r.category,
    subcategory: r.subcategory,
    data: r.data,
    url: r.url,
    divisible: r.divisible,
    issuer: r.issuer,
    creationtxid: r.creationtxid,
    fixedissuance: r.fixedissuance,
    managedissuance: r.managedissuance,
    freezingenabled: r.freezingenabled ?? undefined,
    totaltokens: r.totaltokens,
  };
}

function propertyToRow(p: OmniProperty) {
  return {
    property_id: p.propertyid,
    name: p.name,
    category: p.category ?? "",
    subcategory: p.subcategory ?? "",
    data: p.data ?? "",
    url: p.url ?? "",
    divisible: p.divisible,
    issuer: p.issuer,
    creationtxid: p.creationtxid,
    fixedissuance: p.fixedissuance,
    managedissuance: p.managedissuance,
    freezingenabled: p.freezingenabled ?? null,
    totaltokens: p.totaltokens ?? "0",
    refreshed_at: new Date().toISOString(),
  };
}

export const getToken = createServerFn({ method: "GET" })
  .inputValidator((d: { id: number }) =>
    z.object({ id: z.number().int().positive().max(4294967295) }).parse(d),
  )
  .handler(async ({ data }): Promise<OmniProperty> => {
    try {
      return await rpc<OmniProperty>("omni_getproperty", [data.id]);
    } catch (err) {
      if (err instanceof RpcError && err.code === -8) throw new Error("TOKEN_NOT_FOUND");
      throw err;
    }
  });

export const getAddressBalances = createServerFn({ method: "GET" })
  .inputValidator((d: { address: string }) =>
    z.object({ address: z.string().min(26).max(64) }).parse(d),
  )
  .handler(
    async ({ data }): Promise<Array<{ propertyid: number; name: string; balance: string }>> => {
      type Row = { propertyid: number; name: string; balance: string };
      try {
        return await rpc<Row[]>("omni_getallbalancesforaddress", [data.address]);
      } catch {
        return [];
      }
    },
  );

export const getBalance = createServerFn({ method: "GET" })
  .inputValidator((d: { address: string; id: number }) =>
    z
      .object({ address: z.string().min(26).max(64), id: z.number().int().positive() })
      .parse(d),
  )
  .handler(async ({ data }): Promise<OmniBalance> => {
    return rpc<OmniBalance>("omni_getbalance", [data.address, data.id]);
  });

// ----- Payload builders -----

const amountSchema = z
  .string()
  .regex(/^\d+(\.\d{1,8})?$/, "Amount must be a non-negative number with up to 8 decimals");

export const payloadIssueManaged = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        ecosystem: z.union([z.literal(1), z.literal(2)]),
        divisible: z.boolean(),
        category: z.string().max(255),
        subcategory: z.string().max(255),
        name: z.string().min(1).max(255),
        url: z.string().max(255),
        data: z.string().max(255),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<string> => {
    return rpc<string>("omni_createpayload_issuancemanaged", [
      data.ecosystem,
      data.divisible ? 2 : 1,
      0,
      data.category,
      data.subcategory,
      data.name,
      data.url,
      data.data,
    ]);
  });

export const payloadGrant = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        propertyId: z.number().int().positive(),
        amount: amountSchema,
        grantData: z.string().max(59).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<string> => {
    return rpc<string>("omni_createpayload_grant", [
      data.propertyId,
      data.amount,
      data.grantData,
    ]);
  });

export const payloadRevoke = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        propertyId: z.number().int().positive(),
        amount: amountSchema,
        memo: z.string().max(59).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<string> => {
    return rpc<string>("omni_createpayload_revoke", [
      data.propertyId,
      data.amount,
      data.memo,
    ]);
  });

export const payloadSimpleSend = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        propertyId: z.number().int().positive(),
        amount: amountSchema,
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<string> => {
    return rpc<string>("omni_createpayload_simplesend", [data.propertyId, data.amount]);
  });

// ----- Holders & tx history for a property -----

export const getTopHolders = createServerFn({ method: "GET" })
  .inputValidator((d: { id: number; limit?: number }) =>
    z
      .object({ id: z.number().int().positive(), limit: z.number().int().min(1).max(200).default(25) })
      .parse(d),
  )
  .handler(
    async ({
      data,
    }): Promise<Array<{ address: string; balance: string; reserved: string }>> => {
      try {
        const rows = await rpc<Array<{ address: string; balance: string; reserved: string }>>(
          "omni_getallbalancesforid",
          [data.id],
        );
        return rows
          .filter((r) => Number(r.balance) > 0 || Number(r.reserved) > 0)
          .sort((a, b) => Number(b.balance) - Number(a.balance))
          .slice(0, data.limit);
      } catch (err) {
        console.error("[getTopHolders]", err);
        throw new Error("Couldn't load holders from the node right now.");
      }
    },
  );

export type GrantEntry = {
  txid: string;
  grant?: string;
  revoke?: string;
  block?: number;
  blocktime?: number;
  /** True when the per-tx lookup failed — time is unknown, not "unconfirmed". */
  lookupFailed?: boolean;
};

export type GrantsInfo = {
  name: string;
  issuer: string;
  creationtxid: string;
  totaltokens: string;
  issuances: GrantEntry[];
};

export const getGrants = createServerFn({ method: "GET" })
  .inputValidator((d: { id: number }) =>
    z.object({ id: z.number().int().positive() }).parse(d),
  )
  .handler(async ({ data }): Promise<GrantsInfo | null> => {
    try {
      const info = await rpc<GrantsInfo>("omni_getgrants", [data.id]);
      const entries = [...(info.issuances ?? [])];

      // The node's grant list isn't reliably chronological, so look up each
      // issuance tx and sort by confirmation time (unconfirmed first).
      const enriched: GrantEntry[] = [];
      const CHUNK = 8;
      for (let i = 0; i < entries.length; i += CHUNK) {
        const slice = entries.slice(i, i + CHUNK);
        const resolved = await Promise.all(
          slice.map(async (e) => {
            try {
              const tx = await omniTx<{ block?: number; blocktime?: number }>(e.txid);
              return { ...e, block: tx.block, blocktime: tx.blocktime };
            } catch {
              return { ...e, lookupFailed: true };
            }
          }),
        );
        enriched.push(...resolved);
      }

      enriched.sort((a, b) => {
        if (!!a.lookupFailed !== !!b.lookupFailed) return a.lookupFailed ? 1 : -1;
        const at = a.blocktime ?? Number.MAX_SAFE_INTEGER;
        const bt = b.blocktime ?? Number.MAX_SAFE_INTEGER;
        if (bt !== at) return bt - at;
        const ab = a.block ?? Number.MAX_SAFE_INTEGER;
        const bb = b.block ?? Number.MAX_SAFE_INTEGER;
        return bb - ab;
      });

      return { ...info, issuances: enriched };
    } catch (err) {
      // Fixed-supply tokens have no grants; anything else is a real failure.
      if (err instanceof RpcError && /managed|not a managed|fixed/i.test(err.message)) return null;
      console.error("[getGrants]", err);
      throw new Error("Couldn't load the transaction history from the node right now.");
    }
  });


// ----- Address Omni tx history -----

export type OmniAddressTx = {
  txid: string;
  type: string;
  type_int?: number;
  propertyid?: number;
  propertyname?: string;
  divisible?: boolean;
  amount?: string;
  sendingaddress?: string;
  referenceaddress?: string;
  valid?: boolean;
  confirmations?: number;
  blocktime?: number;
  block?: number;
  /** Send To Many (type 7): every receiver and its amount. */
  receivers?: { address: string; amount: string }[];
};

type OmniIndexRow = {
  receivers?: unknown;
  receiver_addresses?: string[] | null;
  txid: string;
  block: number | null;
  blocktime: number | null;
  positioninblock: number | null;
  type: string;
  type_int: number | null;
  propertyid: number | null;
  propertyname: string | null;
  divisible: boolean | null;
  amount: string | null;
  sendingaddress: string | null;
  referenceaddress: string | null;
  valid: boolean | null;
};

function indexRowToTx(r: OmniIndexRow): OmniAddressTx {
  return {
    txid: r.txid,
    type: r.type,
    type_int: r.type_int ?? undefined,
    propertyid: r.propertyid ?? undefined,
    propertyname: r.propertyname ?? undefined,
    divisible: r.divisible ?? undefined,
    amount: r.amount ?? undefined,
    sendingaddress: r.sendingaddress ?? undefined,
    referenceaddress: r.referenceaddress ?? undefined,
    valid: r.valid ?? undefined,
    blocktime: r.blocktime ?? undefined,
    block: r.block ?? undefined,
    receivers: Array.isArray(r.receivers)
      ? (r.receivers as { address: string; amount: string }[])
      : undefined,
  };
}

function txToIndexRow(tx: OmniAddressTx) {
  return {
    txid: tx.txid,
    block: tx.block ?? null,
    blocktime: tx.blocktime ?? null,
    positioninblock: null,
    type: tx.type ?? "",
    type_int: tx.type_int ?? null,
    propertyid: tx.propertyid ?? null,
    propertyname: tx.propertyname ?? null,
    divisible: tx.divisible ?? null,
    amount: tx.amount ?? null,
    sendingaddress: tx.sendingaddress ?? null,
    referenceaddress: tx.referenceaddress ?? null,
    valid: tx.valid ?? null,
    receivers: tx.receivers ?? null,
    receiver_addresses: tx.receivers ? tx.receivers.map((r) => r.address) : null,
    indexed_at: new Date().toISOString(),
  };
}

type RawVout = { n: number; scriptPubKey: { hex: string; address?: string; addresses?: string[] } };

/** Decode the receiver list of an Omni Send To Many (type 7) tx from its outputs. */
async function decodeSendToManyReceivers(
  txid: string,
  divisible: boolean,
): Promise<{ propertyid: number; receivers: { address: string; amount: string }[] }> {
  const raw = await rpc<{ vout: RawVout[] }>("getrawtransaction", [txid, true]);
  const vouts = [...raw.vout].sort((a, b) => a.n - b.n);
  let packet = "";
  for (const v of vouts) {
    const h = v.scriptPubKey.hex;
    if (!h.startsWith("6a")) continue;
    let i = 2;
    const op = parseInt(h.slice(i, i + 2), 16);
    i += 2;
    if (op === 0x4c) i += 2; // PUSHDATA1 length byte
    else if (op === 0x4d) i += 4;
    const data = h.slice(i);
    if (data.startsWith("6f6d6e69")) packet += data.slice(8);
  }
  // version(2) type(2) property(4) count(1) then count × [vout(1) amount(8)]
  const n = parseInt(packet.slice(16, 18), 16);
  const out: { address: string; amount: string }[] = [];
  for (let k = 0; k < n; k++) {
    const off = 18 + k * 18;
    const idx = parseInt(packet.slice(off, off + 2), 16);
    const units = BigInt("0x" + packet.slice(off + 2, off + 18));
    const v = vouts.find((o) => o.n === idx);
    const address = v?.scriptPubKey.address ?? v?.scriptPubKey.addresses?.[0];
    if (!address) continue;
    const s = units.toString().padStart(9, "0");
    out.push({ address, amount: divisible ? `${s.slice(0, -8)}.${s.slice(-8)}` : units.toString() });
  }
  return { propertyid: parseInt(packet.slice(8, 16), 16), receivers: out };
}

async function withReceivers(tx: OmniAddressTx): Promise<OmniAddressTx> {
  if (tx.type_int !== 7) return tx;
  // The node's omni_gettransaction omits property + receivers for type 7,
  // so read them from the payload; amounts need the token's divisibility.
  const first = await decodeSendToManyReceivers(tx.txid, true);
  const prop = await rpc<{ name: string; divisible: boolean }>("omni_getproperty", [first.propertyid]);
  const decoded = prop.divisible ? first : await decodeSendToManyReceivers(tx.txid, false);
  const total = decoded.receivers.reduce((s, r) => s + Number(r.amount), 0);
  return {
    ...tx,
    propertyid: first.propertyid,
    propertyname: tx.propertyname ?? prop.name,
    divisible: prop.divisible,
    amount: tx.amount ?? (prop.divisible ? total.toFixed(8) : String(total)),
    receivers: decoded.receivers,
  };
}

async function resolveOmniTxs(txids: string[]): Promise<OmniAddressTx[]> {
  const out: OmniAddressTx[] = [];
  const CHUNK = 12;
  for (let i = 0; i < txids.length; i += CHUNK) {
    const resolved = await Promise.all(
      txids.slice(i, i + CHUNK).map(async (txid) => {
        try {
          return await withReceivers(await omniTx<OmniAddressTx>(txid));
        } catch {
          return null;
        }
      }),
    );
    for (const tx of resolved) if (tx && tx.txid && tx.type) out.push(tx);
  }
  return out;
}

export type OmniSyncResult = {
  scannedFrom: number;
  tip: number;
  added: number;
  remaining: number;
  error?: string;
};

/**
 * Incrementally indexes Omni Layer transactions into `omni_tx_index`.
 *
 * The node only tracks per-address Omni history for wallet addresses and the
 * mempool indexer paginates poorly, so we keep our own index: the chain-wide
 * Omni tx set is small and `omni_listblockstransactions` returns a whole block
 * range in one call. Work is time-budgeted and committed batch-by-batch so a
 * cold index backfills across several calls instead of timing out.
 */
async function syncIndex(budgetMs = 12_000): Promise<OmniSyncResult> {
  const started = Date.now();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const info = await rpc<{ block: number }>("omni_getinfo");
  const tip = info.block;

  // The chain-wide Omni tx set is small, so always diff the full range against
  // what we already have — no watermark to get stuck behind during backfill.
  const from = 1;
  const txids = await rpc<string[]>("omni_listblockstransactions", [from, tip]);

  const known = new Set<string>();
  const PAGE = 1000;
  for (let offset = 0; ; offset += PAGE) {
    const { data: page } = await supabaseAdmin
      .from("omni_tx_index")
      .select("txid")
      .range(offset, offset + PAGE - 1);
    for (const r of page ?? []) known.add(r.txid);
    if (!page || page.length < PAGE) break;
  }

  // Send To Many rows indexed before receiver decoding existed get redone.
  const { data: stale } = await supabaseAdmin
    .from("omni_tx_index")
    .select("txid")
    .eq("type_int", 7)
    .is("receiver_addresses", null);
  for (const r of stale ?? []) known.delete(r.txid);

  // Newest blocks first so recent activity shows up on the first pass.
  const missing = txids.filter((id) => !known.has(id)).reverse();
  if (missing.length === 0) return { scannedFrom: from, tip, added: 0, remaining: 0 };



  let added = 0;
  let done = 0;
  let lastError: string | undefined;
  const BATCH = 24;
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    const resolved = await resolveOmniTxs(batch);
    if (resolved.length > 0) {
      const { error } = await supabaseAdmin
        .from("omni_tx_index")
        .upsert(resolved.map(txToIndexRow), { onConflict: "txid" });
      if (error) {
        // Don't let one bad row stall the whole backfill.
        lastError = `omni_tx_index upsert: ${error.message}`;
      } else {
        added += resolved.length;
      }
    }
    done += batch.length;
    if (Date.now() - started > budgetMs) break;
  }

  return {
    scannedFrom: from,
    tip,
    added,
    remaining: missing.length - done,
    ...(lastError ? { error: lastError } : {}),
  };
}


export const syncOmniTxIndex = createServerFn({ method: "POST" }).handler(
  async (): Promise<OmniSyncResult> => syncIndex(),
);



export const getAddressOmniHistory = createServerFn({ method: "GET" })
  .inputValidator((d: { address: string }) =>
    z.object({ address: z.string().min(26).max(64) }).parse(d),
  )
  .handler(async ({ data }): Promise<OmniAddressTx[]> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const addr = data.address;

    const readIndex = async () => {
      const { data: rows } = await supabaseAdmin
        .from("omni_tx_index")
        .select("*")
        .or(
          `sendingaddress.eq.${addr},referenceaddress.eq.${addr},receiver_addresses.cs.{${addr}}`,
        )
        .order("block", { ascending: false })
        .limit(500);
      return (rows ?? []) as OmniIndexRow[];
    };

    // Keep the index warm: fills a cold index and picks up new blocks.
    try {
      await syncIndex(8_000);
    } catch (err) {
      console.error("omni index sync failed", err);
    }



    // For a multisend received by this address, show this address's share.
    const indexed = (await readIndex()).map(indexRowToTx).map((tx) => {
      const mine = tx.receivers?.find((r) => r.address === addr);
      return mine && tx.sendingaddress !== addr
        ? { ...tx, referenceaddress: addr, amount: mine.amount }
        : tx;
    });

    // Unconfirmed activity isn't in any block yet — pull it straight from the node.
    let pending: OmniAddressTx[] = [];
    try {
      const mempool = await rpc<OmniAddressTx[]>("omni_listpendingtransactions", [addr]);
      pending = (mempool ?? []).filter((tx) => tx && tx.txid && tx.type);
    } catch {
      /* ignore */
    }

    const seen = new Set(indexed.map((t) => t.txid));
    const all = [...pending.filter((t) => !seen.has(t.txid)), ...indexed];

    return all.sort((a, b) => {
      const at = a.blocktime ?? Number.MAX_SAFE_INTEGER;
      const bt = b.blocktime ?? Number.MAX_SAFE_INTEGER;
      if (bt !== at) return bt - at;
      return (b.block ?? Number.MAX_SAFE_INTEGER) - (a.block ?? Number.MAX_SAFE_INTEGER);
    });
  });






// ----- Esplora proxy (also avoids browser CORS surprises) -----

export const getUtxos = createServerFn({ method: "GET" })
  .inputValidator((d: { address: string }) =>
    z.object({ address: z.string().min(26).max(64) }).parse(d),
  )
  .handler(async ({ data }): Promise<EsploraUtxo[]> => {
    return esplora<EsploraUtxo[]>(`/address/${data.address}/utxo`);
  });

export const getRawTx = createServerFn({ method: "GET" })
  .inputValidator((d: { txid: string }) =>
    z.object({ txid: z.string().regex(/^[0-9a-f]{64}$/i) }).parse(d),
  )
  .handler(async ({ data }): Promise<string> => {
    const res = await fetch(`${esploraBase()}/tx/${data.txid}/hex`);
    if (!res.ok) throw new Error(`Esplora /tx/${data.txid}/hex HTTP ${res.status}`);
    return await res.text();
  });

export const getFeeRate = createServerFn({ method: "GET" }).handler(async (): Promise<number> => {
  try {
    const fees = await esplora<{ halfHourFee?: number; hourFee?: number }>(
      "/v1/fees/recommended",
    );
    return fees.halfHourFee ?? fees.hourFee ?? 5;
  } catch {
    return 5;
  }
});

export const broadcastTx = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ rawHex: z.string().regex(/^[0-9a-f]+$/i).min(20) }).parse(d),
  )
  .handler(async ({ data }): Promise<string> => {
    const res = await fetch(`${esploraBase()}/tx`, {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: data.rawHex,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Broadcast failed: ${text.slice(0, 200)}`);
    return text.trim(); // txid
  });

