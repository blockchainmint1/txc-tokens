import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Plus, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Layout } from "@/components/site/Layout";
import { Hash, Tag } from "@/components/site/Mono";
import { TokenIcon } from "@/components/site/TokenIcon";
import { listTokens, refreshTokenCache, type OmniProperty } from "@/lib/omni.functions";
import { listIcons } from "@/lib/icons.functions";
import { iconFromTokenData } from "@/lib/icons";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Tokens · Omni on TEXITcoin" },
      {
        name: "description",
        content: "Every Omni Layer token issued on the TEXITcoin chain.",
      },
      { property: "og:title", content: "Tokens · Omni on TEXITcoin" },
      {
        property: "og:description",
        content: "Every Omni Layer token issued on the TEXITcoin chain.",
      },
    ],
  }),
  component: TokenListPage,
});

function TokenListPage() {
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["tokens"],
    queryFn: () => listTokens(),
    staleTime: 30_000,
  });
  const { data: icons } = useQuery({
    queryKey: ["icons"],
    queryFn: () => listIcons(),
    staleTime: 60_000,
  });
  const iconMap = useMemo(() => {
    const m = new Map<number, string>();
    for (const row of icons ?? []) m.set(row.property_id, row.icon_uri);
    return m;
  }, [icons]);
  const [filter, setFilter] = useState("");

  // Kick off a background refresh of the on-chain cache; refetch the list
  // when new tokens or updated supplies are written to the DB.
  useEffect(() => {
    let cancelled = false;
    refreshTokenCache({})
      .then((r) => {
        if (!cancelled && (r.added > 0 || r.updated > 0)) refetch();
      })
      .catch(() => {
        /* ignore — cached data is still shown */
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = filter.trim().toLowerCase();
    if (!q) return data;
    return data.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        String(t.propertyid).includes(q) ||
        t.issuer.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q),
    );
  }, [data, filter]);

  return (
    <Layout>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            <span className="text-muted-foreground">tokens</span>
            <span className="text-primary">/</span>
            <span>all</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Every Omni Layer property issued on TEXITcoin.{" "}
            {data && (
              <span className="text-foreground">
                {data.length} token{data.length === 1 ? "" : "s"}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild size="sm" variant="outline">
            <Link to="/create">
              <Plus className="h-4 w-4 mr-1" /> Create token
            </Link>
          </Button>
        </div>
      </div>

      <div className="mb-4 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="filter by name, id, issuer, category…"
            className="pl-9 font-mono"
          />
        </div>
        <Button variant="ghost" size="sm" onClick={() => refetch()} disabled={isFetching}>
          {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : "refresh"}
        </Button>
      </div>

      {isLoading && (
        <div className="rounded-md border border-border bg-card/40 p-12 text-center text-muted-foreground text-sm">
          <Loader2 className="h-5 w-5 animate-spin mx-auto mb-3 text-primary" />
          loading tokens from node…
        </div>
      )}

      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {(error as Error).message}
        </div>
      )}

      {data && data.length === 0 && (
        <div className="rounded-md border border-border bg-card/40 p-12 text-center text-muted-foreground text-sm">
          <p>No tokens have been issued yet.</p>
          <Button asChild className="mt-4">
            <Link to="/create">Create the first one</Link>
          </Button>
        </div>
      )}

      {filtered.length > 0 && <TokenTable tokens={filtered} iconMap={iconMap} />}
    </Layout>
  );
}

function TokenTable({
  tokens,
  iconMap,
}: {
  tokens: OmniProperty[];
  iconMap: Map<number, string>;
}) {
  return (
    <div className="rounded-md border border-border bg-card/40 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border">
          <tr>
            <th className="text-left px-3 py-2 font-medium">id</th>
            <th className="text-left px-3 py-2 font-medium">name</th>
            <th className="text-left px-3 py-2 font-medium">category</th>
            <th className="text-left px-3 py-2 font-medium">issuer</th>
            <th className="text-right px-3 py-2 font-medium">supply</th>
            <th className="text-center px-3 py-2 font-medium">flags</th>
          </tr>
        </thead>
        <tbody>
          {tokens.map((t) => (
            <tr
              key={t.propertyid}
              className="border-b border-border/40 last:border-0 hover:bg-primary/5 transition-colors"
            >
              <td className="px-3 py-2.5">
                <Link
                  to="/token/$id"
                  params={{ id: String(t.propertyid) }}
                  className="text-primary font-mono"
                >
                  #{t.propertyid}
                </Link>
              </td>
              <td className="px-3 py-2.5">
                <Link
                  to="/token/$id"
                  params={{ id: String(t.propertyid) }}
                  className="hover:text-primary font-semibold flex items-center gap-2.5"
                >
                  <TokenIcon
                    iconUri={iconMap.get(t.propertyid) ?? iconFromTokenData(t.data)}
                    seed={t.propertyid}
                    size="sm"
                  />
                  {t.name}
                </Link>
              </td>
              <td className="px-3 py-2.5 text-muted-foreground text-xs">
                {t.category || "—"}
                {t.subcategory && (
                  <span className="opacity-60"> / {t.subcategory}</span>
                )}
              </td>
              <td className="px-3 py-2.5">
                <Hash value={t.issuer} />
              </td>
              <td className="px-3 py-2.5 text-right font-mono">{t.totaltokens}</td>
              <td className="px-3 py-2.5 text-center space-x-1">
                {t.managedissuance ? (
                  <Tag tone="primary">managed</Tag>
                ) : (
                  <Tag>fixed</Tag>
                )}
                {t.divisible ? <Tag>div</Tag> : <Tag>indiv</Tag>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
