import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Internal helpers — invoked only inside .handler() bodies so secrets and the
// Esplora base URL stay out of the client bundle.
// ---------------------------------------------------------------------------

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
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`RPC ${method} HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  const json = (await res.json()) as { result?: T; error?: { message: string } };
  if (json.error) throw new Error(`RPC ${method}: ${json.error.message}`);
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
  .inputValidator((d: { id: number }) => z.object({ id: z.number().int().positive() }).parse(d))
  .handler(async ({ data }): Promise<OmniProperty> => {
    return rpc<OmniProperty>("omni_getproperty", [data.id]);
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
        grantData: z.string().max(60).default(""),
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
        memo: z.string().max(60).default(""),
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
      } catch {
        return [];
      }
    },
  );

export type GrantEntry = {
  txid: string;
  grant?: string;
  revoke?: string;
  block?: number;
  blocktime?: number;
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
              const tx = await rpc<{ block?: number; blocktime?: number }>(
                "omni_gettransaction",
                [e.txid],
              );
              return { ...e, block: tx.block, blocktime: tx.blocktime };
            } catch {
              return e;
            }
          }),
        );
        enriched.push(...resolved);
      }

      enriched.sort((a, b) => {
        const at = a.blocktime ?? Number.MAX_SAFE_INTEGER;
        const bt = b.blocktime ?? Number.MAX_SAFE_INTEGER;
        if (bt !== at) return bt - at;
        const ab = a.block ?? Number.MAX_SAFE_INTEGER;
        const bb = b.block ?? Number.MAX_SAFE_INTEGER;
        return bb - ab;
      });

      return { ...info, issuances: enriched };
    } catch {
      return null;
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
};

export const getAddressOmniHistory = createServerFn({ method: "GET" })
  .inputValidator((d: { address: string }) =>
    z.object({ address: z.string().min(26).max(64) }).parse(d),
  )
  .handler(async ({ data }): Promise<OmniAddressTx[]> => {
    const sortNewestFirst = (txs: OmniAddressTx[]) =>
      txs.sort((a, b) => {
        const at = a.blocktime ?? Number.MAX_SAFE_INTEGER;
        const bt = b.blocktime ?? Number.MAX_SAFE_INTEGER;
        if (bt !== at) return bt - at;
        return (b.block ?? 0) - (a.block ?? 0);
      });

    // 1) Fast path: node wallet knows the address.
    try {
      const pageSize = 1000;
      const txs: OmniAddressTx[] = [];
      let skip = 0;
      while (true) {
        const page = await rpc<OmniAddressTx[]>("omni_listtransactions", [
          data.address,
          pageSize,
          skip,
        ]);
        txs.push(...page);
        if (page.length < pageSize) break;
        skip += page.length;
      }
      const valid = txs.filter((tx) => Boolean(tx.txid && tx.type));
      if (valid.length > 0) return sortNewestFirst(valid);
    } catch {
      // fall through to the indexer path
    }

    // 2) Fallback: the node only indexes wallet addresses, so walk the
    // mempool/Esplora indexer for this address and ask the node which of
    // those transactions are Omni transactions.
    try {
      const MAX_TXS = 500;
      const txids: string[] = [];
      let lastSeen = "";
      while (txids.length < MAX_TXS) {
        const page = await esplora<Array<{ txid: string }>>(
          `/address/${data.address}/txs/chain${lastSeen ? `/${lastSeen}` : ""}`,
        );
        if (page.length === 0) break;
        for (const t of page) txids.push(t.txid);
        lastSeen = page[page.length - 1]!.txid;
        if (page.length < 25) break;
      }
      // Include anything still unconfirmed.
      try {
        const pending = await esplora<Array<{ txid: string }>>(
          `/address/${data.address}/txs/mempool`,
        );
        txids.unshift(...pending.map((t) => t.txid));
      } catch {
        /* ignore */
      }

      const out: OmniAddressTx[] = [];
      const CHUNK = 8;
      for (let i = 0; i < txids.length; i += CHUNK) {
        const resolved = await Promise.all(
          txids.slice(i, i + CHUNK).map(async (txid) => {
            try {
              return await rpc<OmniAddressTx>("omni_gettransaction", [txid]);
            } catch {
              return null;
            }
          }),
        );
        for (const tx of resolved) {
          if (tx && tx.txid && tx.type) out.push(tx);
        }
      }
      return sortNewestFirst(out);
    } catch {
      return [];
    }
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
    const res = await fetch(`${ESPLORA}/tx/${data.txid}/hex`);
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
    const res = await fetch(`${ESPLORA}/tx`, {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: data.rawHex,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Broadcast failed: ${text.slice(0, 200)}`);
    return text.trim(); // txid
  });

