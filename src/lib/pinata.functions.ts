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
          .regex(/^image\/(png|jpe?g|gif|webp|svg\+xml)$/i, "Only PNG/JPG/GIF/WebP/SVG are allowed"),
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

    const form = new FormData();
    const blob = new Blob([new Uint8Array(bytes)], { type: data.contentType });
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

    const gateway = normalizeGateway(process.env.PINATA_GW);
    return { cid, uri: `ipfs://${cid}`, gatewayUrl: `${gateway}${cid}` };
  });
