import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, KeyRound, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { iconChallenge, isValidIconUri } from "@/lib/icons";
import { setIcon } from "@/lib/icons.functions";
import { assertTxcWif } from "@/lib/wif";
import { Hash } from "./Mono";
import { TokenIcon } from "./TokenIcon";
import { IconUploadButton } from "./IconUploadButton";

type Status =
  | { kind: "idle" }
  | { kind: "signing" }
  | { kind: "saving" }
  | { kind: "success" }
  | { kind: "error"; message: string };

export function IconUpdateForm({
  propertyId,
  issuerAddress,
  currentIcon,
  onSaved,
}: {
  propertyId: number;
  issuerAddress: string;
  currentIcon: string | null;
  onSaved?: (iconUri: string) => void;
}) {
  const [iconUri, setIconUri] = useState(currentIcon ?? "");
  const [wif, setWif] = useState("");
  const [derivedAddress, setDerivedAddress] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const wifRef = useRef(wif);
  wifRef.current = wif;

  useEffect(() => {
    return () => {
      setWif("");
      wifRef.current = "";
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const t = wif.trim();
    if (!t) {
      setDerivedAddress(null);
      return;
    }
    try {
      assertTxcWif(t);
    } catch {
      setDerivedAddress(null);
      return;
    }
    import("@/lib/tx-builder")
      .then(({ deriveAddressFromWif }) => {
        return deriveAddressFromWif(t);
      })
      .then((address) => {
        if (!cancelled) setDerivedAddress(address);
      })
      .catch(() => {
        if (!cancelled) setDerivedAddress(null);
      });
    return () => {
      cancelled = true;
    };
  }, [wif]);

  const mismatch = derivedAddress && derivedAddress !== issuerAddress;
  const validUri = iconUri.trim() && isValidIconUri(iconUri.trim());
  const busy = status.kind === "signing" || status.kind === "saving";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const w = wifRef.current.trim();
    const u = iconUri.trim();
    if (!validUri) {
      setStatus({ kind: "error", message: "Icon URI must be ipfs://… or https://…" });
      return;
    }
    if (!w) {
      setStatus({ kind: "error", message: "Paste the issuer WIF to prove ownership." });
      return;
    }
    try {
      assertTxcWif(w);
    } catch (err) {
      setStatus({
        kind: "error",
        message: err instanceof Error ? err.message : String(err),
      });
      return;
    }
    if (mismatch) {
      setStatus({
        kind: "error",
        message: `This WIF signs as ${derivedAddress}, not the issuer ${issuerAddress}.`,
      });
      return;
    }

    setStatus({ kind: "signing" });
    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const message = iconChallenge(propertyId, u, timestamp);
      const { signMessageWithWif } = await import("@/lib/tx-builder");
      const signature = await signMessageWithWif(w, message);

      setStatus({ kind: "saving" });
      await setIcon({ data: { propertyId, iconUri: u, timestamp, signature } });

      setWif("");
      wifRef.current = "";
      setStatus({ kind: "success" });
      onSaved?.(u);
    } catch (err) {
      setStatus({
        kind: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="flex items-center gap-3">
        <TokenIcon iconUri={iconUri.trim() || currentIcon} seed={propertyId} size="lg" />
        <div className="text-xs text-muted-foreground">
          Live preview. Falls back to a generated identicon if the URL doesn't load.
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="iconUri" className="text-xs uppercase tracking-wider text-muted-foreground">
          Icon URI
        </Label>
        <Input
          id="iconUri"
          value={iconUri}
          onChange={(e) => setIconUri(e.target.value)}
          placeholder="ipfs://Qm… or https://…"
          className="font-mono"
          maxLength={255}
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
        />
        <IconUploadButton onUploaded={(uri) => setIconUri(uri)} disabled={busy} />
      </div>

      <div className="rounded-md border border-warning/40 bg-warning/5 p-3 flex gap-2 text-xs">
        <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
        <div className="text-muted-foreground">
          Your WIF stays in this browser tab — we only send a signed message proving you control
          the issuer address <Hash value={issuerAddress} />.
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="iconWif" className="text-xs uppercase tracking-wider text-muted-foreground">
          <KeyRound className="inline h-3 w-3 mr-1" />
          Issuer WIF
        </Label>
        <Input
          id="iconWif"
          type="password"
          value={wif}
          onChange={(e) => setWif(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          placeholder="V… (52 chars)"
          className="font-mono"
          disabled={busy}
        />
        {derivedAddress && (
          <div className="text-xs text-muted-foreground flex items-center gap-2">
            <span>Signs as:</span>
            <Hash value={derivedAddress} />
            {mismatch ? (
              <span className="text-destructive">✕ wrong key</span>
            ) : (
              <span className="text-success">✓ matches issuer</span>
            )}
          </div>
        )}
      </div>

      <Button type="submit" disabled={busy || !validUri || !wif.trim() || !!mismatch} className="w-full">
        {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
        {status.kind === "signing"
          ? "Signing…"
          : status.kind === "saving"
            ? "Saving…"
            : "Sign & save icon"}
      </Button>

      {status.kind === "error" && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
          {status.message}
        </div>
      )}
      {status.kind === "success" && (
        <div className="rounded-md border border-success/40 bg-success/5 p-3 text-xs flex items-center gap-2 text-success">
          <CheckCircle2 className="h-4 w-4" />
          Icon saved. It'll show up everywhere on the next refresh.
        </div>
      )}
    </form>
  );
}
