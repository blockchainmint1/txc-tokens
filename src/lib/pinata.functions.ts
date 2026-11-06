import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/**
 * Pinata is only used as our IPFS pinning + gateway provider.
 *  - PINATA_KEY  (server-only) — JWT used to authenticate uploads.
 *  - PINATA_GW   (server-only) — dedicated gateway host, e.g.
 *                  "https://my-gw.mypinata.cloud/ipfs/"
 *                  or just "my-gw.mypinata.cloud". We normalize either form.
 *
 * Anything returned from these functions is safe to expose to the browser.
 */

function normalizeGateway(raw: string | undefined | null): string {
  const fallback = "https://ipfs.io/ipfs/";
  if (!raw) return fallback;
  let g = raw.trim();
  if (!g) return fallback;
  if (!/^https?:\/\//i.test(g)) g = `https://${g}`;
  // Strip trailing slash, then ensure /ipfs/ suffix exactly once.
  g = g.replace(/\/+$/, "");
  if (!/\/ipfs$/i.test(g)) g = `${g}/ipfs`;
  return `${g}/`;
}

function sniffImageType(b: Uint8Array): string | null {
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return "image/gif";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

/** Public IPFS gateway base URL, ending in `/ipfs/`. Safe to ship to client. */
export const getIpfsGateway = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ gateway: string }> => {
    return { gateway: normalizeGateway(process.env.PINATA_GW) };
  },
);

/**
 * Upload a small file (icon) to Pinata. Returns the CID and an ipfs:// URI.
 * The client base64-encodes the file and sends it; we POST to Pinata as
 * multipart/form-data using the server-side JWT.
 */
export const uploadIconToPinata = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        name: z.string().min(1).max(120),
        contentType: z
          .string()
          .regex(/^image\/(png|jpe?g|gif|webp)$/i, "Only PNG/JPG/GIF/WebP are allowed"),
        // ~1MB max after base64 expansion (~750KB raw)
        dataBase64: z.string().min(8).max(1_400_000),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<{ cid: string; uri: string; gatewayUrl: string }> => {
    const jwt = process.env.PINATA_KEY;
    if (!jwt) throw new Error("Pinata is not configured (missing PINATA_KEY).");

    const bytes = Buffer.from(data.dataBase64, "base64");
    if (bytes.length === 0) throw new Error("Empty file payload.");
    if (bytes.length > 1_000_000) throw new Error("File too large (max 1 MB).");

    // Check the real file type from its first bytes, not the browser's claim.
    const sniffed = sniffImageType(bytes);
    if (!sniffed) throw new Error("That file isn't a PNG, JPG, GIF or WebP image.");

    // Rate limit per visitor and reuse earlier pins of the same file.
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const ip =
      getRequestHeader("cf-connecting-ip") ||
      getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    const { createHash } = await import("node:crypto");
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: dup } = await supabaseAdmin
      .from("icon_upload_log")
      .select("cid")
      .eq("sha256", sha256)
      .not("cid", "is", null)
      .limit(1)
      .maybeSingle();
    if (dup?.cid) {
      const gw = normalizeGateway(process.env.PINATA_GW);
      return { cid: dup.cid, uri: `ipfs://${dup.cid}`, gatewayUrl: `${gw}${dup.cid}` };
    }
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count: hourCount } = await supabaseAdmin
      .from("icon_upload_log")
      .select("id", { count: "exact", head: true })
      .eq("ip", ip)
      .gte("created_at", since);
    if ((hourCount ?? 0) >= 10) throw new Error("Upload limit reached (10 per hour). Please try later.");
    const daySince = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: dayCount } = await supabaseAdmin
      .from("icon_upload_log")
      .select("id", { count: "exact", head: true })
      .gte("created_at", daySince);
    if ((dayCount ?? 0) >= 200) throw new Error("Daily upload limit reached for the site. Please try tomorrow.");

    const form = new FormData();
    const blob = new Blob([new Uint8Array(bytes)], { type: sniffed });
    form.append("file", blob, data.name);
    form.append(
      "pinataMetadata",
      JSON.stringify({ name: `omni-icon:${data.name}`, keyvalues: { source: "omni-texit" } }),
    );
    form.append("pinataOptions", JSON.stringify({ cidVersion: 1 }));

    const res = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
      method: "POST",
      headers: { Authorization: `Bearer ${jwt}` },
      body: form,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Pinata upload failed (${res.status}): ${body.slice(0, 200)}`);
    }
    const json = (await res.json()) as { IpfsHash?: string };
    const cid = json.IpfsHash;
    if (!cid) throw new Error("Pinata response missing CID.");

    await supabaseAdmin.from("icon_upload_log").insert({ ip, sha256, cid });
    const gateway = normalizeGateway(process.env.PINATA_GW);
    return { cid, uri: `ipfs://${cid}`, gatewayUrl: `${gateway}${cid}` };
  });
