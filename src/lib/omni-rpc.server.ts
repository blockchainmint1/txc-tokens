// Server-only RPC helper, separated so icons.functions.ts can reuse it without
// pulling in the whole omni.functions module (which already has its own copy).
export async function rpcCall<T = unknown>(method: string, params: unknown[] = []): Promise<T> {
  const url = process.env.TXC_RPC_ADDRESS;
  const user = process.env.TXC_RPC_USER;
  const pass = process.env.TXC_RPC_PASSWORD;
  if (!url || !user || !pass) throw new Error("TXC RPC credentials not configured");
  const auth = Buffer.from(`${user}:${pass}`).toString("base64");
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Basic ${auth}` },
    body: JSON.stringify({ jsonrpc: "1.0", id: "x", method, params }),
  });
  if (!res.ok) throw new Error(`RPC ${method} HTTP ${res.status}`);
  const json = (await res.json()) as { result?: T; error?: { message: string } };
  if (json.error) throw new Error(`RPC ${method}: ${json.error.message}`);
  return json.result as T;
}
