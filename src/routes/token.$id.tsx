import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Flame, Coins, ArrowLeftRight, Loader2 } from "lucide-react";

import { Layout } from "@/components/site/Layout";
import { Hash, Tag } from "@/components/site/Mono";
import { TokenIcon } from "@/components/site/TokenIcon";
import { IconUpdateForm } from "@/components/site/IconUpdateForm";
import { getBalance, getToken, getTopHolders, getGrants } from "@/lib/omni.functions";
import { getIcon } from "@/lib/icons.functions";
import { iconFromTokenData } from "@/lib/icons";
import { isLikelyTxcAddress } from "@/lib/address";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const MEMPOOL = "https://mempool.texitcoin.org";


export const Route = createFileRoute("/token/$id")({
  loader: async ({ params, context }) => {
    if (!/^\d{1,10}$/.test(params.id)) throw notFound();
    const id = Number(params.id);
    if (id <= 0 || id > 4294967295) throw notFound();
    if (String(id) !== params.id) throw redirect({ to: "/token/$id", params: { id: String(id) } });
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
    meta: [
      {
        title: loaderData
          ? `${loaderData.name} · #${loaderData.propertyid} · Omni TEXITcoin`
          : "Token · Omni TEXITcoin",
      },
      { name: "description", content: tokenDescription(loaderData) },
      { property: "og:title", content: `${loaderData?.name ?? "Token"} · Omni TEXITcoin` },
      { property: "og:description", content: tokenDescription(loaderData) },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: ({ error }) => (
    <Layout>
      <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
        {friendlyError(error)}
      </div>
    </Layout>
  ),
  notFoundComponent: () => (
    <Layout>
      <div className="text-center py-12 text-muted-foreground">Token not found.</div>
    </Layout>
  ),
  component: TokenDetailPage,
});

function tokenDescription(t?: { name: string; totaltokens: string } | null) {
  return t
    ? `${t.name} — ${t.totaltokens} total supply, issued on TEXITcoin Omni Layer.`
    : "Omni Layer token on TEXITcoin.";
}

function friendlyError(error: unknown) {
  const msg = error instanceof Error ? error.message : String(error);
  if (/RPC|HTTP \d{3}/.test(msg)) return "Couldn't load this token from the TEXITcoin node. Please try again shortly.";
  return msg;
}

function safeHttpUrl(u: string): string | null {
  try {
    const p = new URL(u).protocol;
    return p === "http:" || p === "https:" ? u : null;
  } catch {
    return null;
  }
}

function TokenDetailPage() {
  const token = Route.useLoaderData();
  const { data: iconRow, refetch: refetchIcon } = useQuery({
    queryKey: ["icon", token.propertyid],
    queryFn: () => getIcon({ data: { propertyId: token.propertyid } }),
    staleTime: 60_000,
  });
  const onChainIcon = iconFromTokenData(token.data);
  const activeIcon = iconRow?.icon_uri ?? onChainIcon;

  return (
    <Layout>
      <div className="mb-2 text-xs">
        <Link to="/" className="text-muted-foreground hover:text-primary">
          ← tokens
        </Link>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div className="flex items-start gap-4">
          <TokenIcon iconUri={activeIcon} seed={token.propertyid} size="lg" alt={`${token.name} icon`} eager />
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl font-bold tracking-tight">
                <span className="text-primary">#{token.propertyid}</span>{" "}
                <span>{token.name}</span>
              </h1>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {token.managedissuance ? <Tag tone="primary">managed</Tag> : <Tag>fixed</Tag>}
              <Tag>{token.divisible ? "divisible" : "indivisible"}</Tag>
              {token.freezingenabled && <Tag tone="warning">freezable</Tag>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {token.managedissuance && (
            <>
              <Button asChild size="sm" variant="outline">
                <Link to="/token/$id/mint" params={{ id: String(token.propertyid) }}>
                  <Coins className="h-4 w-4 mr-1" /> Mint
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/token/$id/burn" params={{ id: String(token.propertyid) }}>
                  <Flame className="h-4 w-4 mr-1" /> Burn
                </Link>
              </Button>
            </>
          )}
          <Button asChild size="sm" variant="outline">
            <Link to="/send" search={{ id: token.propertyid }}>
              <ArrowLeftRight className="h-4 w-4 mr-1" /> Send
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3 mb-6">
        <Field label="Property ID">
          <span className="font-mono">#{token.propertyid}</span>
        </Field>
        <Field label="Total supply">
          <span className="font-mono">{token.totaltokens}</span>
        </Field>
        <Field label="Issuer">
          <Hash value={token.issuer} href={`${MEMPOOL}/address/${token.issuer}`} />
        </Field>
        <Field label="Creation tx">
          <Hash value={token.creationtxid} href={`${MEMPOOL}/tx/${token.creationtxid}`} />
        </Field>

        <Field label="Category">
          <span>
            {token.category || "—"}
            {token.subcategory && (
              <span className="text-muted-foreground"> / {token.subcategory}</span>
            )}
          </span>
        </Field>
        <Field label="URL">
          {token.url && safeHttpUrl(token.url) ? (
            <a
              href={safeHttpUrl(token.url)!}
              target="_blank"
              rel="noreferrer"
              className="text-primary hover:underline break-all"
            >
              {token.url}
            </a>
          ) : token.url ? (
            <span className="break-all">{token.url}</span>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </Field>
        {token.data && (
          <Field label="Data" className="sm:col-span-2">
            <span className="break-all">{token.data}</span>
          </Field>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="min-w-0">
          <BalanceLookup key={token.propertyid} propertyId={token.propertyid} />
        </div>
        <details className="min-w-0 rounded-md border border-border bg-card/40 p-4 group">
          <summary className="text-sm font-semibold cursor-pointer select-none">
            <span className="text-muted-foreground">icon</span>
            <span className="text-primary">/</span>
            <span>I'm the issuer — set or update</span>
          </summary>
          <div className="mt-3">
          <IconUpdateForm
            key={`${token.propertyid}:${activeIcon ?? ""}`}
            propertyId={token.propertyid}
            issuerAddress={token.issuer}
            currentIcon={activeIcon}
            onSaved={() => refetchIcon()}
          />
          </div>
        </details>
      </div>

      <div className="mt-8 grid lg:grid-cols-2 gap-6">
        <div className="min-w-0">
          <TopHolders propertyId={token.propertyid} />
        </div>
        <div className="min-w-0">
        <IssuanceHistory
          propertyId={token.propertyid}
          managed={token.managedissuance}
          creationTxid={token.creationtxid}
        />
        </div>
      </div>
    </Layout>
  );
}



function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-md border border-border bg-card/40 px-3 py-2.5 ${className}`}
    >
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
        {label}
      </div>
      <div className="text-sm">{children}</div>
    </div>
  );
}

function BalanceLookup({ propertyId }: { propertyId: number }) {
  const [addr, setAddr] = useState("");
  const [submittedAddr, setSubmittedAddr] = useState<string | null>(null);
  const valid = isLikelyTxcAddress(addr.trim());

  const { data, isFetching, error, refetch } = useQuery({
    enabled: !!submittedAddr,
    queryKey: ["balance", propertyId, submittedAddr],
    queryFn: () =>
      getBalance({ data: { address: submittedAddr!, id: propertyId } }),
    staleTime: 10_000,
  });

  return (
    <div className="rounded-md border border-border bg-card/40 p-4">
      <h2 className="text-sm font-semibold mb-2">
        <span className="text-muted-foreground">balance</span>
        <span className="text-primary">/</span>
        <span>lookup</span>
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          if (submittedAddr === addr.trim()) void refetch();
          else setSubmittedAddr(addr.trim());
        }}
        className="flex gap-2"
      >
        <Input
          value={addr}
          onChange={(e) => setAddr(e.target.value)}
          placeholder="T… address"
          aria-label="TEXITcoin address to check"
          className="font-mono"
        />
        <Button type="submit" disabled={!valid || isFetching}>
          {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : "check"}
        </Button>
      </form>
      {error && (
        <div className="mt-3 text-xs text-destructive">{(error as Error).message}</div>
      )}
      {data && submittedAddr && (
        <div className="mt-3 text-sm">
          <Hash value={submittedAddr} /> holds{" "}
          <span className="font-mono text-primary text-base">{data.balance}</span>
          {Number(data.reserved) > 0 && (
            <span className="text-muted-foreground text-xs ml-2">
              ({data.reserved} reserved)
            </span>
          )}
          <div className="text-xs text-muted-foreground mt-1">
            <Link
              to="/address/$addr"
              params={{ addr: submittedAddr }}
              className="hover:text-primary"
            >
              view all balances for this address →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function TopHolders({ propertyId }: { propertyId: number }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["holders", propertyId],
    queryFn: () => getTopHolders({ data: { id: propertyId, limit: 25 } }),
    staleTime: 30_000,
  });

  return (
    <div className="rounded-md border border-border bg-card/40 p-4">
      <h2 className="text-sm font-semibold mb-3">
        <span className="text-muted-foreground">top</span>
        <span className="text-primary">/</span>
        <span>holders</span>
      </h2>
      {isLoading && (
        <div className="text-xs text-muted-foreground flex items-center gap-2">
          <Loader2 className="h-3 w-3 animate-spin" /> loading holders…
        </div>
      )}
      {error && (
        <div className="text-xs text-destructive">{(error as Error).message}</div>
      )}
      {data && data.length === 0 && (
        <div className="text-xs text-muted-foreground">No holders yet.</div>
      )}
      {data && data.length > 0 && (
        <ol className="text-xs divide-y divide-border">
          {data.map((h, i) => (
            <li key={h.address} className="flex items-center justify-between gap-3 py-1.5">
              <span className="flex items-center gap-2 min-w-0">
                <span className="text-muted-foreground w-5 tabular-nums">{i + 1}.</span>
                <Link
                  to="/address/$addr"
                  params={{ addr: h.address }}
                  className="font-mono truncate hover:text-primary"
                  title={h.address}
                >
                  {h.address.slice(0, 8)}…{h.address.slice(-6)}
                </Link>
              </span>
              <span className="font-mono text-primary tabular-nums">{h.balance}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function IssuanceHistory({
  propertyId,
  managed,
  creationTxid,
}: {
  propertyId: number;
  managed: boolean;
  creationTxid: string;
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["grants", propertyId],
    queryFn: () => getGrants({ data: { id: propertyId } }),
    staleTime: 30_000,
    enabled: managed,
  });

  return (
    <div className="rounded-md border border-border bg-card/40 p-4">
      <h2 className="text-sm font-semibold mb-3">
        <span className="text-muted-foreground">tx</span>
        <span className="text-primary">/</span>
        <span>history</span>
      </h2>

      <div className="text-xs mb-3 pb-3 border-b border-border">
        <span className="text-muted-foreground">creation · </span>
        <Hash value={creationTxid} href={`${MEMPOOL}/tx/${creationTxid}`} />
      </div>

      {!managed && (
        <div className="text-xs text-muted-foreground">
          Fixed-supply token — no post-issuance history. Individual sends are visible on
          each holder's{" "}
          <a
            href="https://mempool.texitcoin.org"
            target="_blank"
            rel="noreferrer"
            className="text-primary hover:underline"
          >
            mempool
          </a>{" "}
          address page.
        </div>
      )}

      {managed && isLoading && (
        <div className="text-xs text-muted-foreground flex items-center gap-2">
          <Loader2 className="h-3 w-3 animate-spin" /> loading history…
        </div>
      )}
      {managed && error && (
        <div className="text-xs text-destructive">{(error as Error).message}</div>
      )}
      {managed && !isLoading && !error && (!data || data.issuances.length === 0) && (
        <div className="text-xs text-muted-foreground">No grants or revokes yet.</div>
      )}
      {managed && data && data.issuances.length > 0 && (
        <ol className="text-xs divide-y divide-border">
          {data.issuances.map((e) => {
            const isGrant = e.grant !== undefined;
            const amount = e.grant ?? e.revoke ?? "";
            return (
              <li key={e.txid} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 py-1.5">
                <span className="flex items-center gap-2 min-w-0">
                  <Tag tone={isGrant ? "success" : "destructive"}>
                    {isGrant ? "grant" : "revoke"}
                  </Tag>
                  <Hash value={e.txid} href={`${MEMPOOL}/tx/${e.txid}`} />
                </span>
                <span className="flex items-center gap-3 ml-auto">
                  <span
                    className={`font-mono tabular-nums ${isGrant ? "text-success" : "text-destructive"}`}
                  >
                    {isGrant ? "+" : "−"}
                    {amount}
                  </span>
                  {e.blocktime ? (
                    <time
                      dateTime={new Date(e.blocktime * 1000).toISOString()}
                      className="text-[11px] text-muted-foreground tabular-nums"
                    >
                      {new Date(e.blocktime * 1000).toLocaleString(undefined, {
                        year: "numeric",
                        month: "short",
                        day: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">
                      {e.lookupFailed ? "—" : "unconfirmed"}
                    </span>
                  )}
                </span>

              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

