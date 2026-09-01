import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Internal helpers — invoked only inside .handler() bodies so secrets and the
// Esplora base URL stay out of the client bundle.
// ---------------------------------------------------------------------------

async function rpc<T = unknown>(method: string, params: unknown[] = []): Promise<T> {
  const url = process.env.TXC_RPC_ADDRESS;
  const user = process.env.TXC_RPC_USER;
  const pass = process.env.TXC_RPC_PASSWORD;
  if (!url || !user || !pass) {
    throw new Error("TXC RPC credentials not configured");
  }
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

const ESPLORA = "https://mempool.texitcoin.org/api";

async function esplora<T>(path: string): Promise<T> {
  const res = await fetch(`${ESPLORA}${path}`);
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
      // Node returns oldest → newest; reverse so newest is on top.
      return { ...info, issuances: [...info.issuances].reverse() };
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
  .inputValidator((d: { address: string; limit?: number }) =>
    z
      .object({
        address: z.string().min(26).max(64),
        limit: z.number().int().min(1).max(100).default(50),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<OmniAddressTx[]> => {
    type EsploraAddrTx = {
      txid: string;
      status: { confirmed: boolean; block_height?: number; block_time?: number };
    };
    let txs: EsploraAddrTx[] = [];
    try {
      txs = await esplora<EsploraAddrTx[]>(`/address/${data.address}/txs`);
    } catch {
      return [];
    }
    const slice = txs.slice(0, data.limit);
    const results = await Promise.all(
      slice.map(async (t) => {
        try {
          const ot = await rpc<OmniAddressTx>("omni_gettransaction", [t.txid]);
          return { ...ot, blocktime: ot.blocktime ?? t.status.block_time };
        } catch {
          return null;
        }
      }),
    );
    const valid: OmniAddressTx[] = [];
    for (const r of results) {
      if (r && r.type) valid.push(r);
    }
    valid.sort((a, b) => (b.blocktime ?? 0) - (a.blocktime ?? 0));
    return valid;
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

