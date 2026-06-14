import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, KeyRound, CheckCircle2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  broadcastTx,
  getFeeRate,
  getRawTx,
  getUtxos,
} from "@/lib/omni.functions";
import { isLikelyTxcAddress } from "@/lib/address";
import { assertTxcWif } from "@/lib/wif";
import { Hash } from "./Mono";

type Status =
  | { kind: "idle" }
  | { kind: "signing" }
  | { kind: "broadcasting" }
  | { kind: "success"; txid: string }
  | { kind: "error"; message: string };

export type SignAndBroadcastProps = {
  /** Builds the OP_RETURN payload for this action. Throws on validation errors. */
  buildPayload: () => Promise<string>;
  /** Recipient for the dust output. Defaults to the issuer address (mint/burn). */
  recipient?: string;
  /** If set, the derived address from the pasted WIF must equal this address. */
  requireAddress?: string;
  actionLabel: string; // e.g. "Mint", "Burn", "Send", "Create token"
  /** Optional: called after a successful broadcast. */
  onBroadcast?: (txid: string) => void;
  /** Extra disabled condition from the parent form. */
  disabled?: boolean;
};

export function SignAndBroadcast({
  buildPayload,
  recipient,
  requireAddress,
  actionLabel,
  onBroadcast,
  disabled,
}: SignAndBroadcastProps) {
  const [wif, setWif] = useState("");
  const [derivedAddress, setDerivedAddress] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const wifRef = useRef(wif);
  wifRef.current = wif;

  // Always wipe the WIF when this component unmounts.
  useEffect(() => {
    return () => {
      setWif("");
      wifRef.current = "";
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const trimmed = wif.trim();
    if (!trimmed) {
      setDerivedAddress(null);
      return;
    }
    try {
      assertTxcWif(trimmed);
    } catch {
      setDerivedAddress(null);
      return;
    }
    import("@/lib/tx-builder")
      .then(({ deriveAddressFromWif }) => {
        return deriveAddressFromWif(trimmed);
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

  const addressMismatch =
    requireAddress && derivedAddress && derivedAddress !== requireAddress;

  const isBusy = status.kind === "signing" || status.kind === "broadcasting";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isBusy) return;
    const wifVal = wifRef.current.trim();
    if (!wifVal) {
      setStatus({ kind: "error", message: "Paste a WIF first." });
      return;
    }
    try {
      assertTxcWif(wifVal);
    } catch (err) {
      setStatus({
        kind: "error",
        message: err instanceof Error ? err.message : String(err),
      });
      return;
    }
    if (recipient && !isLikelyTxcAddress(recipient)) {
      setStatus({ kind: "error", message: "Recipient address is invalid." });
      return;
    }
    if (addressMismatch) {
      setStatus({
        kind: "error",
        message: `This WIF belongs to ${derivedAddress}, not the token issuer (${requireAddress}).`,
      });
      return;
    }

    setStatus({ kind: "signing" });
    try {
      const { buildOmniTx, deriveAddressFromWif } = await import("@/lib/tx-builder");
      const issuer = await deriveAddressFromWif(wifVal);
      const [payloadHex, utxos, feeRate] = await Promise.all([
        buildPayload(),
        getUtxos({ data: { address: issuer } }),
        getFeeRate(),
      ]);
      if (utxos.length === 0) {
        throw new Error(
          `Address ${issuer} has no UTXOs. Send some TXC there first to pay for fees + dust output.`,
        );
      }
      // Fetch raw hex for each input (needed for nonWitnessUtxo).
      const uniqueTxids = Array.from(new Set(utxos.map((u) => u.txid)));
      const rawList = await Promise.all(
        uniqueTxids.map((txid) => getRawTx({ data: { txid } }).then((hex) => [txid, hex] as const)),
      );
      const rawTxByTxid = Object.fromEntries(rawList);

      const built = await buildOmniTx({
        wif: wifVal,
        payloadHex,
        utxos,
        rawTxByTxid,
        recipientAddress: recipient,
        feeRateSatPerVb: feeRate,
      });

      setStatus({ kind: "broadcasting" });
      const txid = await broadcastTx({ data: { rawHex: built.rawHex } });

      // Wipe the WIF on success.
      setWif("");
      wifRef.current = "";
      setStatus({ kind: "success", txid });
      onBroadcast?.(txid);
    } catch (err) {
      console.error("[SignAndBroadcast] submit failed", err);
      if (err instanceof Error && err.stack) console.error(err.stack);
      const message = err instanceof Error ? err.message : String(err);
      setStatus({ kind: "error", message });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-md border border-warning/40 bg-warning/5 p-3 flex gap-2 text-xs">
        <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
        <div>
          <div className="text-warning font-semibold uppercase tracking-wider">
            Private key warning
          </div>
          <div className="text-muted-foreground">
            Your WIF stays in this browser tab — only the signed transaction is sent to our
            server. Anyone who sees this WIF controls your funds. Don't paste keys you don't
            own.
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="wif" className="text-xs uppercase tracking-wider text-muted-foreground">
          <KeyRound className="inline h-3 w-3 mr-1" />
          Issuer WIF (private key)
        </Label>
        <Input
          id="wif"
          type="password"
          value={wif}
          onChange={(e) => setWif(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          placeholder="V… (52 chars)"
          className="font-mono"
          disabled={isBusy}
        />
        {derivedAddress && (
          <div className="text-xs text-muted-foreground flex items-center gap-2">
            <span>Signs as:</span>
            <Hash value={derivedAddress} />
            {requireAddress && (
              addressMismatch ? (
                <span className="text-destructive">✕ doesn't match issuer</span>
              ) : (
                <span className="text-success">✓ matches issuer</span>
              )
            )}
          </div>
        )}
      </div>

      <Button
        type="submit"
        disabled={isBusy || disabled || !wif.trim() || !!addressMismatch}
        className="w-full"
      >
        {isBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
        {status.kind === "signing"
          ? "Signing in your browser…"
          : status.kind === "broadcasting"
            ? "Broadcasting…"
            : `Sign & ${actionLabel}`}
      </Button>

      {status.kind === "error" && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
          {status.message}
        </div>
      )}
      {status.kind === "success" && (
        <div className="rounded-md border border-success/40 bg-success/5 p-3 text-xs space-y-1.5">
          <div className="flex items-center gap-2 text-success font-semibold uppercase tracking-wider">
            <CheckCircle2 className="h-4 w-4" />
            Broadcast
          </div>
          <div className="text-muted-foreground">
            txid <Hash value={status.txid} full /> — Omni only parses after the first
            confirmation, then the token state will update.
          </div>
          <div className="flex gap-3 pt-1">
            <a
              href={`https://mempool.texitcoin.org/tx/${status.txid}`}
              target="_blank"
              rel="noreferrer"
              className="text-primary hover:underline"
            >
              View on mempool ↗
            </a>
            <Link to="/" className="text-primary hover:underline">
              Back to tokens
            </Link>
          </div>
        </div>
      )}
    </form>
  );
}
