import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

import { Layout } from "@/components/site/Layout";
import { Hash } from "@/components/site/Mono";
import { getAddressBalances } from "@/lib/omni.functions";
import { isLikelyTxcAddress } from "@/lib/tx-builder";

export const Route = createFileRoute("/address/$addr")({
  beforeLoad: ({ params }) => {
    if (!isLikelyTxcAddress(params.addr)) throw notFound();
  },
  head: ({ params }) => ({
    meta: [
      { title: `${params.addr.slice(0, 8)}… · Address · Omni TEXITcoin` },
      {
        name: "description",
        content: `Omni Layer token balances for TEXITcoin address ${params.addr}.`,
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
        {error.message}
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
        <Hash value={addr} full />
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Omni Layer token balances. Native TXC balance shows on the{" "}
        <a
          href={`https://mempool.texitcoin.org/address/${addr}`}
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
    </Layout>
  );
}
