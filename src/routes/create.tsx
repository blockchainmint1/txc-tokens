import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { Layout } from "@/components/site/Layout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SignAndBroadcast } from "@/components/site/SignAndBroadcast";
import { TokenIcon } from "@/components/site/TokenIcon";
import { IconUploadButton } from "@/components/site/IconUploadButton";
import { payloadIssueManaged } from "@/lib/omni.functions";
import { embedIconInData, isValidIconUri } from "@/lib/icons";

export const Route = createFileRoute("/create")({
  head: () => ({
    meta: [
      { title: "Create token · Omni TEXITcoin" },
      {
        name: "description",
        content:
          "Create a new managed Omni Layer token on TEXITcoin. Define name, category, divisibility — mint and burn later.",
      },
    ],
  }),
  component: CreatePage,
});

function CreatePage() {
  const [ecosystem, setEcosystem] = useState<"1" | "2">("1");
  const [divisible, setDivisible] = useState(true);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [subcategory, setSubcategory] = useState("");
  const [url, setUrl] = useState("");
  const [data, setData] = useState("");
  const [iconUri, setIconUri] = useState("");

  const iconUriTrimmed = iconUri.trim();
  const iconUriOk = iconUriTrimmed === "" || isValidIconUri(iconUriTrimmed);
  const encodedData = iconUriOk && iconUriTrimmed ? embedIconInData(data, iconUriTrimmed) : data;
  const dataTooLong = encodedData.length > 255;
  const canSubmit = name.trim().length > 0 && iconUriOk && !dataTooLong;

  return (
    <Layout>
      <div className="mb-2 text-xs">
        <Link to="/" className="text-muted-foreground hover:text-primary">
          ← tokens
        </Link>
      </div>
      <h1 className="text-2xl font-bold tracking-tight mb-1">
        <span className="text-muted-foreground">create</span>
        <span className="text-primary">/</span>
        <span>managed token</span>
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Issues a new <strong className="text-foreground">managed</strong> Omni property. After
        creation you (the issuer) can mint and burn at any time from the token's page.
      </p>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="space-y-4 rounded-md border border-border bg-card/40 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            metadata
          </h2>

          <div className="space-y-1.5">
            <Label htmlFor="name">Name *</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. AcmeToken"
              maxLength={255}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="category">Category</Label>
              <Input
                id="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Token"
                maxLength={255}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="subcategory">Subcategory</Label>
              <Input
                id="subcategory"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                placeholder="Reward"
                maxLength={255}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="url">URL</Label>
            <Input
              id="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com"
              maxLength={255}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="iconUri">Icon</Label>
            <div className="flex items-center gap-3">
              <TokenIcon
                iconUri={iconUriOk ? iconUriTrimmed : null}
                seed={name || "preview"}
                size="md"
              />
              <Input
                id="iconUri"
                value={iconUri}
                onChange={(e) => setIconUri(e.target.value)}
                placeholder="ipfs://Qm… or https://…"
                className="font-mono"
                maxLength={255}
              />
            </div>
            <IconUploadButton onUploaded={(uri) => setIconUri(uri)} />
            <p className="text-[11px] text-muted-foreground">
              Stored on-chain inside the data field — you can change it later by signing.
            </p>
            {iconUriTrimmed && !iconUriOk && (
              <p className="text-[11px] text-destructive">
                Must start with <code>ipfs://</code> or <code>https://</code>.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="data">Data (extra notes)</Label>
            <Textarea
              id="data"
              value={data}
              onChange={(e) => setData(e.target.value)}
              placeholder="Free-form description (kept short — embedded in the tx)"
              maxLength={255}
              rows={2}
            />
            <p className="text-[11px] text-muted-foreground">
              On-chain payload: <span className="font-mono">{encodedData.length}</span>/255 chars
              {dataTooLong && (
                <span className="text-destructive"> — too long, shorten notes or icon URL</span>
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="eco">Ecosystem</Label>
              <Select value={ecosystem} onValueChange={(v) => setEcosystem(v as "1" | "2")}>
                <SelectTrigger id="eco">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Main (1)</SelectItem>
                  <SelectItem value="2">Test (2)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="div">Divisible</Label>
              <div className="flex items-center gap-2 h-9 px-3 rounded-md border border-input bg-input">
                <Switch id="div" checked={divisible} onCheckedChange={setDivisible} />
                <span className="text-sm text-muted-foreground">
                  {divisible ? "8 decimals" : "integer only"}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4 rounded-md border border-border bg-card/40 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            sign & broadcast
          </h2>
          <SignAndBroadcast
            actionLabel="Create token"
            disabled={!canSubmit}
            buildPayload={() =>
              payloadIssueManaged({
                data: {
                  ecosystem: Number(ecosystem) as 1 | 2,
                  divisible,
                  category: category.trim(),
                  subcategory: subcategory.trim(),
                  name: name.trim(),
                  url: url.trim(),
                  data: encodedData.trim(),
                },
              })
            }
          />
          {!canSubmit && (
            <p className="text-xs text-muted-foreground">
              Fill in a name to enable signing.
            </p>
          )}
        </div>
      </div>
    </Layout>
  );
}
