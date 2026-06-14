import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { iconChallenge, isValidIconUri } from "./icons";

type IconRow = {
  property_id: number;
  icon_uri: string;
  issuer_address: string;
  signed_at: string;
};

/** Fetch all known icon overrides at once. Cheap — one row per token, tiny payload. */
export const listIcons = createServerFn({ method: "GET" }).handler(async (): Promise<IconRow[]> => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("token_icons")
    .select("property_id, icon_uri, issuer_address, signed_at");
  if (error) throw new Error(error.message);
  return (data ?? []) as IconRow[];
});

export const getIcon = createServerFn({ method: "GET" })
  .inputValidator((d: { propertyId: number }) =>
    z.object({ propertyId: z.number().int().positive() }).parse(d),
  )
  .handler(async ({ data }): Promise<IconRow | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("token_icons")
      .select("property_id, icon_uri, issuer_address, signed_at")
      .eq("property_id", data.propertyId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (row as IconRow | null) ?? null;
  });

/**
 * Update a token's icon. Verifies the WIF-signed challenge proves control of
 * the property's issuer address. WIF never leaves the client — only the
 * base64 signature reaches us.
 */
export const setIcon = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        propertyId: z.number().int().positive(),
        iconUri: z.string().min(4).max(255),
        timestamp: z.number().int().positive(),
        signature: z.string().min(1).max(200),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<{ ok: true }> => {
    if (!isValidIconUri(data.iconUri)) {
      throw new Error("Icon URI must be ipfs://… or https://…");
    }
    // Reject replays / future-dated signatures (allow 10 min skew).
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - data.timestamp) > 600) {
      throw new Error("Signature timestamp out of range — please retry.");
    }

    // Pull issuer from the node so we trust on-chain truth, not client claims.
    const { rpcCall } = await import("./omni-rpc.server");
    const property = await rpcCall<{ issuer: string }>("omni_getproperty", [data.propertyId]);
    if (!property?.issuer) throw new Error("Property not found");

    const message = iconChallenge(data.propertyId, data.iconUri, data.timestamp);

    // Verify on the server — Node's bitcoinjs-message works the same as in-browser.
    const bm = await import("bitcoinjs-message");
    const verify = (bm as unknown as { verify?: typeof bm.verify; default?: { verify: typeof bm.verify } }).verify
      ?? (bm as unknown as { default: { verify: typeof bm.verify } }).default.verify;
    const { TXC } = await import("./txc-network");
    let valid = false;
    try {
      valid = verify(message, property.issuer, data.signature, TXC.messagePrefix);
    } catch (e) {
      throw new Error(
        `Signature verification failed: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
    if (!valid) {
      throw new Error(
        `Signature does not match issuer ${property.issuer}. Sign with the issuer's WIF.`,
      );
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("token_icons").upsert(
      {
        property_id: data.propertyId,
        icon_uri: data.iconUri,
        issuer_address: property.issuer,
        signature: data.signature,
        signed_message: message,
        signed_at: new Date(data.timestamp * 1000).toISOString(),
      },
      { onConflict: "property_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });
