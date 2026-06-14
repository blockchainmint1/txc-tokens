// Client-safe icon helpers: parse data field, resolve ipfs:// URIs, generate identicons.
// The IPFS gateway is configurable at runtime — call setIpfsGateway() once on
// app boot (we fetch it from the server, where PINATA_GW lives).
let ipfsGateway = "https://ipfs.io/ipfs/";

export function setIpfsGateway(gateway: string) {
  if (gateway && /^https?:\/\//i.test(gateway)) {
    ipfsGateway = gateway.endsWith("/") ? gateway : `${gateway}/`;
  }
}

export function getCurrentIpfsGateway(): string {
  return ipfsGateway;
}

/** Try to parse a token's on-chain `data` field for `{"icon":"..."}`. */
export function iconFromTokenData(data: string | undefined | null): string | null {
  if (!data) return null;
  const trimmed = data.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed) as { icon?: unknown };
    if (typeof parsed.icon === "string" && parsed.icon.trim()) return parsed.icon.trim();
  } catch {
    /* ignore */
  }
  return null;
}

/** Embed an icon URI into a token's on-chain `data` field, preserving anything else. */
export function embedIconInData(existing: string, iconUri: string): string {
  const trimmed = existing.trim();
  const icon = iconUri.trim();
  let base: Record<string, unknown> = {};
  if (trimmed.startsWith("{")) {
    try {
      base = JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      base = { note: trimmed };
    }
  } else if (trimmed) {
    base = { note: trimmed };
  }
  if (icon) base.icon = icon;
  else delete base.icon;
  return JSON.stringify(base);
}

/** Resolve ipfs://Qm…/path → gateway URL. Pass through https/http. Returns null for empty/junk. */
export function resolveIconUri(uri: string | null | undefined): string | null {
  if (!uri) return null;
  const trimmed = uri.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("ipfs://")) {
    return IPFS_GATEWAY + trimmed.slice("ipfs://".length).replace(/^ipfs\//, "");
  }
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) return trimmed;
  // Bare CID
  if (/^(Qm[a-zA-Z0-9]{44}|b[a-z2-7]{58,})(\/.+)?$/.test(trimmed)) return IPFS_GATEWAY + trimmed;
  return null;
}

/** Validate that a user-pasted icon URI is something we'll accept. */
export function isValidIconUri(uri: string): boolean {
  return resolveIconUri(uri) !== null;
}

/** Deterministic 5x5 identicon SVG data-URI for fallback (mirrors GitHub-style blockies). */
export function identiconDataUri(seed: string | number): string {
  const s = String(seed);
  // Simple FNV-1a 32-bit hash → seeds a tiny LCG.
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return ((h ^= h >>> 15) >>> 0) / 0x100000000;
  };
  // Pick a saturated hue from the seed for the foreground.
  const hue = Math.floor(rand() * 360);
  const fg = `hsl(${hue} 70% 55%)`;
  const bg = `hsl(${(hue + 180) % 360} 30% 18%)`;
  // 5x5 grid, mirrored horizontally → 3 cols × 5 rows of bits.
  let cells = "";
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 3; x++) {
      if (rand() > 0.5) {
        cells += `<rect x='${x}' y='${y}' width='1' height='1'/>`;
        if (x < 2) cells += `<rect x='${4 - x}' y='${y}' width='1' height='1'/>`;
      }
    }
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 5 5' shape-rendering='crispEdges'><rect width='5' height='5' fill='${bg}'/><g fill='${fg}'>${cells}</g></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** The exact message format the issuer signs to prove control. Keep in sync server-side. */
export function iconChallenge(propertyId: number, iconUri: string, timestamp: number): string {
  return `omni-texit:set-icon\nproperty=${propertyId}\nicon=${iconUri}\nts=${timestamp}`;
}
