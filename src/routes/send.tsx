import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Layout } from "@/components/site/Layout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SignAndBroadcast } from "@/components/site/SignAndBroadcast";
import { payloadSimpleSend } from "@/lib/omni.functions";
import { isLikelyTxcAddress } from "@/lib/tx-builder";

export const Route = createFileRoute("/send")({
  validateSearch: z
    .object({ id: z.coerce.number().int().positive().optional() })
    .parse,
  head: () => ({
    meta: [
      { title: "Send tokens · Omni TEXITcoin" },
      { name: "description", content: "Transfer Omni Layer tokens between TEXITcoin addresses." },
    ],
  }),
  component: SendPage,
});

function SendPage() {
  const search = Route.useSearch();
  const [propertyId, setPropertyId] = useState<string>(
    search.id ? String(search.id) : "",
  );
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");

  const idValid = /^\d+$/.test(propertyId) && Number(propertyId) > 0;
  const recipientValid = isLikelyTxcAddress(recipient.trim());
  const amountValid = /^\d+(\.\d{1,8})?$/.test(amount.trim()) && Number(amount) > 0;
  const canSubmit = idValid && recipientValid && amountValid;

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
      <p className="text-sm text-muted-foreground mb-6">
        Simple send between two TEXITcoin addresses. Sign with the{" "}
        <strong className="text-foreground">sender's</strong> WIF.
      </p>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="space-y-4 rounded-md border border-border bg-card/40 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            transfer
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
          </div>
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
        </div>

        <div className="space-y-4 rounded-md border border-border bg-card/40 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            sign & broadcast
          </h2>
          <SignAndBroadcast
            actionLabel="Send"
            disabled={!canSubmit}
            recipient={recipient.trim()}
            buildPayload={() =>
              payloadSimpleSend({
                data: { propertyId: Number(propertyId), amount: amount.trim() },
              })
            }
          />
        </div>
      </div>
    </Layout>
  );
}
