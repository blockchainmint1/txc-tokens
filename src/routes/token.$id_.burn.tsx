import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";

import { Layout } from "@/components/site/Layout";
import { Hash, Tag } from "@/components/site/Mono";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SignAndBroadcast } from "@/components/site/SignAndBroadcast";
import { getToken, payloadRevoke } from "@/lib/omni.functions";

export const Route = createFileRoute("/token/$id_/burn")({
  loader: async ({ params, context }) => {
    const id = Number(params.id);
    if (!/^\d{1,10}$/.test(params.id) || id <= 0 || id > 4294967295) throw notFound();
    try {
      return await context.queryClient.ensureQueryData({
        queryKey: ["token", id],
        queryFn: () => getToken({ data: { id } }),
      });
    } catch (err) {
      if (err instanceof Error && err.message.includes("TOKEN_NOT_FOUND")) throw notFound();
      throw err;
    }
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `Burn ${loaderData?.name ?? "token"} · Omni TEXITcoin` },
      { name: "description", content: `Issuer-only form for ${loaderData?.name ?? "an Omni token"} on TEXITcoin.` },
      { property: "og:title", content: `${loaderData?.name ?? "Token"} · Omni TEXITcoin` },
      { property: "og:description", content: `Issuer-only form for ${loaderData?.name ?? "an Omni token"} on TEXITcoin.` },
    ],
  }),
  errorComponent: ({ error }) => (
    <Layout>
      <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
        {error instanceof Error ? error.message : String(error)}
      </div>
    </Layout>
  ),
  notFoundComponent: () => (
    <Layout>
      <div className="text-center py-12 text-muted-foreground">Token not found.</div>
    </Layout>
  ),
  component: BurnPage,
});

function BurnPage() {
  const token = Route.useLoaderData();
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");

  const amountValid = (token.divisible ? /^\d+(\.\d{1,8})?$/ : /^\d+$/).test(amount.trim()) && Number(amount) > 0;
  const memoBytes = new TextEncoder().encode(memo).length;
  const memoOk = memoBytes <= 59;

  if (!token.managedissuance) {
    return (
      <Layout>
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          This is a fixed-supply token. Burn isn't available.
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="mb-2 text-xs">
        <Link
          to="/token/$id"
          params={{ id: String(token.propertyid) }}
          className="text-muted-foreground hover:text-primary"
        >
          ← {token.name}
        </Link>
      </div>
      <div className="flex items-center gap-3 mb-1">
        <h1 className="text-2xl font-bold tracking-tight">
          <span className="text-muted-foreground">burn</span>
          <span className="text-primary">/</span>
          <span>#{token.propertyid} {token.name}</span>
        </h1>
        <Tag tone="destructive">revoke</Tag>
      </div>
      <p className="text-sm text-muted-foreground mb-6">
        Permanently destroys tokens held by the issuer{" "}
        <Hash value={token.issuer} />. Reduces total supply.
      </p>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="space-y-4 rounded-md border border-border bg-card/40 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            revoke details
          </h2>
          <div className="space-y-1.5">
            <Label htmlFor="amount">Amount to burn *</Label>
            <Input
              id="amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={token.divisible ? "10.00000000" : "10"}
              className="font-mono"
              inputMode="decimal"
            />
            <p className="text-xs text-muted-foreground">
              Must be ≤ the issuer's current balance.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="memo">Burn memo</Label>
            <Input
              id="memo"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="optional reason"
              maxLength={59}
            />
            <p className={`text-xs ${memoOk ? "text-muted-foreground" : "text-destructive"}`}>
              {memoBytes}/59 bytes
            </p>
          </div>
        </div>

        <div className="space-y-4 rounded-md border border-border bg-card/40 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            sign & broadcast
          </h2>
          <SignAndBroadcast
            actionLabel="Burn"
            disabled={!amountValid || !memoOk}
            requireAddress={token.issuer}
            buildPayload={() =>
              payloadRevoke({
                data: {
                  propertyId: token.propertyid,
                  amount: amount.trim(),
                  memo,
                },
              })
            }
          />
        </div>
      </div>
    </Layout>
  );
}
