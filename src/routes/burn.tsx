import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { Layout } from "@/components/site/Layout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/burn")({
  head: () => ({
    meta: [
      { title: "Burn tokens · Omni TEXITcoin" },
      {
        name: "description",
        content: "Revoke / burn units of a managed Omni Layer token on TEXITcoin.",
      },
    ],
  }),
  component: BurnPicker,
});

function BurnPicker() {
  const navigate = useNavigate();
  const [id, setId] = useState("");
  const valid = /^\d+$/.test(id) && Number(id) > 0;

  return (
    <Layout>
      <h1 className="text-2xl font-bold tracking-tight mb-1">
        <span className="text-muted-foreground">burn</span>
        <span className="text-primary">/</span>
        <span>tokens</span>
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Enter the property ID of a <strong className="text-foreground">managed</strong> token you
        issued. You'll be taken to its burn page.
      </p>

      <form
        className="max-w-md space-y-4 rounded-md border border-border bg-card/40 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          navigate({ to: "/token/$id/burn", params: { id } });
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="pid">Token property ID *</Label>
          <Input
            id="pid"
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder="e.g. 21"
            className="font-mono"
            inputMode="numeric"
            autoFocus
          />
        </div>
        <Button type="submit" disabled={!valid} className="w-full">
          Continue →
        </Button>
      </form>
    </Layout>
  );
}
