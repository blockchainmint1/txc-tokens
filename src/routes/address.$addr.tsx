import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Loader2 } from "lucide-react";

import { Layout } from "@/components/site/Layout";
import { Hash, Tag } from "@/components/site/Mono";
import {
  getAddressBalances,
  getAddressOmniHistory,
  syncOmniTxIndex,
  type OmniAddressTx,
} from "@/lib/omni.functions";
import { isLikelyTxcAddress } from "@/lib/address";


const MEMPOOL = "https://mempool.texitcoin.org";

export const Route = createFileRoute("/address/$addr")({
  beforeLoad: ({ params }) => {
    if (!isLikelyTxcAddress(params.addr)) throw notFound();
  },
  head: ({ params }) => ({
    meta: [
      { title: `${params.addr.slice(0, 8)}… · Address · Omni TEXITcoin` },
      {
        name: "description",
        content: `Omni Layer token balances and transaction history for TEXITcoin address ${params.addr}.`,
      },
    ],
  }),
  notFoundComponent: () => (
    <Layout>
      <div className="text-center py-12 text-muted-foreground">
        Not a valid TEXITcoin address.
      </div>
    </Layout>
  ),
  errorComponent: ({ error }) => (
    <Layout>
      <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
        {error instanceof Error ? error.message : String(error)}
      </div>
    </Layout>
  ),
  component: AddressPage,
});

function AddressPage() {
  const { addr } = Route.useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ["addr-balances", addr],
    queryFn: () => getAddressBalances({ data: { address: addr } }),
    staleTime: 10_000,
  });

  return (
    <Layout>
      <div className="mb-2 text-xs">
        <Link to="/" className="text-muted-foreground hover:text-primary">
          ← tokens
        </Link>
      </div>
      <h1 className="text-xl font-bold tracking-tight mb-1">
        <span className="text-muted-foreground">address</span>
        <span className="text-primary">/</span>
        <Hash value={addr} full href={`${MEMPOOL}/address/${addr}`} />
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Omni Layer token balances and history. Native TXC balance shows on the{" "}
        <a
          href={`${MEMPOOL}/address/${addr}`}
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline"
        >
          mempool explorer
        </a>
        .
      </p>

      {isLoading && (
        <div className="rounded-md border border-border bg-card/40 p-12 text-center">
          <Loader2 className="h-5 w-5 animate-spin mx-auto text-primary" />
        </div>
      )}
      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {(error as Error).message}
        </div>
      )}
      {data && data.length === 0 && (
        <div className="rounded-md border border-border bg-card/40 p-8 text-center text-sm text-muted-foreground">
          No Omni tokens held by this address.
        </div>
      )}
      {data && data.length > 0 && (
        <div className="rounded-md border border-border bg-card/40 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border">
              <tr>
                <th className="text-left px-3 py-2 font-medium">id</th>
                <th className="text-left px-3 py-2 font-medium">name</th>
                <th className="text-right px-3 py-2 font-medium">balance</th>
              </tr>
            </thead>
            <tbody>
              {data.map((b) => (
                <tr
                  key={b.propertyid}
                  className="border-b border-border/40 last:border-0 hover:bg-primary/5"
                >
                  <td className="px-3 py-2.5">
                    <Link
                      to="/token/$id"
                      params={{ id: String(b.propertyid) }}
                      className="text-primary font-mono"
                    >
                      #{b.propertyid}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5">
                    <Link
                      to="/token/$id"
                      params={{ id: String(b.propertyid) }}
                      className="hover:text-primary"
                    >
                      {b.name}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">{b.balance}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-8">
        <AddressHistory addr={addr} />
      </div>
    </Layout>
  );
}

function AddressHistory({ addr }: { addr: string }) {
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["addr-history", addr],
    queryFn: () => getAddressOmniHistory({ data: { address: addr } }),
    staleTime: 15_000,
  });

  // A cold index backfills in time-budgeted passes; keep going until it's done,
  // refreshing the list after each pass.
  const [backfilling, setBackfilling] = useState(false);
  useQuery({
    queryKey: ["omni-index-sync", addr],
    enabled: !isLoading,
    refetchInterval: backfilling ? 1_000 : false,
    queryFn: async () => {
      const res = await syncOmniTxIndex();
      setBackfilling(res.remaining > 0);
      if (res.added > 0) {
        await queryClient.invalidateQueries({ queryKey: ["addr-history", addr] });
      }
      return res;
    },
  });


  return (
    <div className="rounded-md border border-border bg-card/40 p-4">
      <h2 className="text-sm font-semibold mb-3">
        <span className="text-muted-foreground">tx</span>
        <span className="text-primary">/</span>
        <span>history</span>
        <span className="text-muted-foreground text-xs font-normal ml-2">
          (newest first, recent activity)
        </span>
      </h2>

      {isLoading && (
        <div className="text-xs text-muted-foreground flex items-center gap-2">
          <Loader2 className="h-3 w-3 animate-spin" /> loading history…
        </div>
      )}
      {error && (
        <div className="text-xs text-destructive">{(error as Error).message}</div>
      )}
      {data && data.length === 0 && (
        <div className="text-xs text-muted-foreground">
          No Omni transactions found for this address.
        </div>
      )}
      {data && data.length > 0 && (
        <ol className="text-xs divide-y divide-border">
          {data.map((tx) => (
            <HistoryRow key={tx.txid} tx={tx} viewer={addr} />
          ))}
        </ol>
      )}
    </div>
  );
}

function HistoryRow({ tx, viewer }: { tx: OmniAddressTx; viewer: string }) {
  const isSender = tx.sendingaddress === viewer;
  const direction =
    tx.type_int === 0 || tx.type_int === 7 // simple send / send to many
      ? isSender
        ? "out"
        : "in"
      : null;
  const amountSign =
    direction === "out" ? "−" : direction === "in" ? "+" : "";
  const amountTone =
    direction === "out"
      ? "text-destructive"
      : direction === "in"
        ? "text-success"
        : "text-foreground";

  const when = tx.blocktime
    ? new Date(tx.blocktime * 1000).toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "unconfirmed";


  const counterparty =
    direction === "out"
      ? tx.type_int === 7
        ? null
        : tx.referenceaddress
      : direction === "in" ? tx.sendingaddress : null;

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <div className="flex items-center gap-2 min-w-0 flex-wrap">
        <Tag tone={tx.valid === false ? "destructive" : "primary"}>{tx.type}</Tag>
        {tx.propertyid !== undefined && (
          <Link
            to="/token/$id"
            params={{ id: String(tx.propertyid) }}
            className="text-primary hover:underline font-mono"
          >
            #{tx.propertyid}
          </Link>
        )}
        {tx.propertyname && (
          <span className="text-muted-foreground truncate">{tx.propertyname}</span>
        )}
        <Hash value={tx.txid} href={`${MEMPOOL}/tx/${tx.txid}`} />
        {counterparty && (
          <span className="text-muted-foreground">
            {direction === "out" ? "→ " : "← "}
            <Link
              to="/address/$addr"
              params={{ addr: counterparty }}
              className="font-mono hover:text-primary"
            >
              {counterparty.slice(0, 8)}…{counterparty.slice(-6)}
            </Link>
          </span>
        )}
      </div>
      <div className="flex items-center gap-3 ml-auto">
        {tx.amount && (
          <span className={`font-mono tabular-nums ${amountTone}`}>
            {amountSign}
            {tx.amount}
          </span>
        )}
        <span className="text-[10px] text-muted-foreground tabular-nums">{when}</span>
      </div>
    </li>
  );
}
