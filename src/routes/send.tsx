import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";

import { Layout } from "@/components/site/Layout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SignAndBroadcast } from "@/components/site/SignAndBroadcast";
import { getToken, payloadSimpleSend } from "@/lib/omni.functions";
import { isLikelyTxcAddress } from "@/lib/address";
import {
  buildSendToManyChunks,
  formatUnits,
  parseRecipients,
  STM_MAX_RECEIVERS,
  toOmniUnits,
} from "@/lib/send-to-many";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/send")({
  validateSearch: z
    .object({
      id: z.coerce.number().int().positive().optional(),
      mode: z.enum(["one", "many"]).optional(),
    })
    .parse,
  head: () => ({
    meta: [
      { title: "Send tokens · Omni TEXITcoin" },
      {
        name: "description",
        content:
          "Transfer Omni Layer tokens between TEXITcoin addresses — to one recipient or up to 255 at once.",
      },
      { property: "og:title", content: "Send tokens · Omni TEXITcoin" },
      {
        property: "og:description",
        content: "Send Omni tokens on TEXITcoin to one address or up to 255 in a single transaction.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SendPage,
});

function SendPage() {
  const search = Route.useSearch();
  const [mode, setMode] = useState<"one" | "many">(search.mode ?? "one");
  const [propertyId, setPropertyId] = useState<string>(search.id ? String(search.id) : "");
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [list, setList] = useState("");
  const [token, setToken] = useState<{ name: string; divisible: boolean } | null>(null);

  const idValid = /^\d+$/.test(propertyId) && Number(propertyId) > 0;

  useEffect(() => {
    setToken(null);
    if (!idValid) return;
    let alive = true;
    const t = setTimeout(() => {
      getToken({ data: { id: Number(propertyId) } })
        .then((p) => alive && setToken({ name: p.name, divisible: p.divisible }))
        .catch(() => alive && setToken(null));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [propertyId, idValid]);

  const recipientValid = isLikelyTxcAddress(recipient.trim());
  const amountValid = /^\d+(\.\d{1,8})?$/.test(amount.trim()) && Number(amount) > 0;

  const parsed = useMemo(() => parseRecipients(list), [list]);
  const manyTotal = useMemo(() => {
    if (!token || parsed.errors.length || parsed.rows.length === 0) return null;
    try {
      const sum = parsed.rows.reduce((s, r) => s + toOmniUnits(r.amount, token.divisible), 0n);
      return formatUnits(sum, token.divisible);
    } catch (e) {
      return e instanceof Error ? e : null;
    }
  }, [parsed, token]);
  const manyValid =
    idValid && !!token && parsed.rows.length > 0 && parsed.errors.length === 0 && typeof manyTotal === "string";

  return (
    <Layout>
      <div className="mb-2 text-xs">
        <Link to="/" className="text-muted-foreground hover:text-primary">
          ← tokens
        </Link>
      </div>
      <h1 className="text-2xl font-bold tracking-tight mb-1">
        <span className="text-muted-foreground">send</span>
        <span className="text-primary">/</span>
        <span>tokens</span>
      </h1>
      <p className="text-sm text-muted-foreground mb-4">
        Send between TEXITcoin addresses. Sign with the{" "}
        <strong className="text-foreground">sender's</strong> WIF.
      </p>

      <div className="inline-flex rounded-md border border-border p-0.5 mb-6 text-xs">
        {(["one", "many"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={cn(
              "px-3 py-1.5 rounded uppercase tracking-wider",
              mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {m === "one" ? "One recipient" : `Multisend (up to ${STM_MAX_RECEIVERS})`}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="space-y-4 rounded-md border border-border bg-card/40 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            {mode === "one" ? "transfer" : "multisend"}
          </h2>
          <div className="space-y-1.5">
            <Label htmlFor="pid">Token property ID *</Label>
            <Input
              id="pid"
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
              placeholder="e.g. 21"
              className="font-mono"
              inputMode="numeric"
            />
            {token && (
              <p className="text-xs text-muted-foreground">
                {token.name} · {token.divisible ? "divisible (8 decimals)" : "whole units only"}
              </p>
            )}
          </div>

          {mode === "one" ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="to">Recipient address *</Label>
                <Input
                  id="to"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="T…"
                  className="font-mono"
                />
                {recipient.trim() && !recipientValid && (
                  <p className="text-xs text-destructive">Not a valid TEXITcoin address.</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="amount">Amount *</Label>
                <Input
                  id="amount"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="1.00000000"
                  className="font-mono"
                  inputMode="decimal"
                />
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="list">Recipients and amounts *</Label>
              <Textarea
                id="list"
                value={list}
                onChange={(e) => setList(e.target.value)}
                rows={10}
                spellCheck={false}
                className="font-mono text-xs"
                placeholder={`One per line:\nT...A 0.5\nT...B 0.25\n\nor: sendmany T...A 0.5 T...B 0.25\nor: { "T...A": 0.5, "T...B": 0.25 }`}
              />
              {parsed.rows.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {parsed.rows.length} recipient{parsed.rows.length === 1 ? "" : "s"}
                  {typeof manyTotal === "string" && (
                    <>
                      {" "}· total <span className="text-foreground font-mono">{manyTotal}</span>
                      {token ? ` ${token.name}` : ""}
                    </>
                  )}{" "}
                  · costs {(parsed.rows.length * 0.0001).toFixed(4)} TXC in dust + fee
                </p>
              )}
              {[...parsed.errors.slice(0, 5), ...(manyTotal instanceof Error ? [manyTotal.message] : [])].map(
                (e) => (
                  <p key={e} className="text-xs text-destructive">
                    {e}
                  </p>
                ),
              )}
            </div>
          )}
        </div>

        <div className="space-y-4 rounded-md border border-border bg-card/40 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            sign & broadcast
          </h2>
          {mode === "one" ? (
            <SignAndBroadcast
              key="one"
              actionLabel="Send"
              disabled={!(idValid && recipientValid && amountValid)}
              recipient={recipient.trim()}
              buildPayload={() =>
                payloadSimpleSend({
                  data: { propertyId: Number(propertyId), amount: amount.trim() },
                })
              }
            />
          ) : (
            <SignAndBroadcast
              key="many"
              actionLabel={`Send to ${parsed.rows.length || "many"}`}
              disabled={!manyValid}
              buildPayload={async () => ""}
              multi={{
                recipients: parsed.rows.map((r) => r.address),
                buildChunks: () =>
                  buildSendToManyChunks(Number(propertyId), parsed.rows, token?.divisible ?? true),
              }}
            />
          )}
        </div>
      </div>
    </Layout>
  );
}
