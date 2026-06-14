# Omni Token Explorer for TEXITcoin

A web app that replaces the old `tokens.texitcoin.org`: browse Omni Layer tokens issued on TEXITcoin, look up balances, and let token issuers create / mint / burn managed tokens. Signing happens **client-side** with a WIF the user pastes (never leaves the browser unencrypted); our backend only broadcasts the signed transaction through the TEXITcoin Core / Omni RPC.

This reuses the patterns already documented in the [TEXITcoin.org project](/projects/34565094-3905-4629-b19a-ad31bb8bb153) (`src/routes/build.tsx`), so the RPC URL, auth, and Omni call shapes get copied from there — no guesswork.

---

## What you get in v1

**Public explorer (no sign-in needed)**
- `/` — list of all Omni tokens on TEXITcoin (id, name, ticker, issuer, total supply, divisible/indivisible, managed flag).
- `/token/$id` — token detail: full metadata, recent issuance/transfer txs, "look up balance by address" box.
- `/address/$addr` — all token balances held by an address.

**Issuance flows (require pasting a WIF in the browser)**
- `/create` — create a new managed token (name, ticker, category, subcategory, URL, data, divisible y/n, ecosystem main/test). Fields are pre-set per Omni spec.
- `/token/$id/mint` — issuer-only mint additional supply (Grant).
- `/token/$id/burn` — issuer-only burn (Revoke).
- `/send` — optional bonus: simple transfer between addresses (same shape as mint).

Each flow:
1. User pastes WIF + optional grant memo / amount.
2. Browser derives address, asks node for UTXOs of that address (read-only RPC via our server), builds the Class-C OP_RETURN tx with `omni` magic + payload from `omni_createpayload_*`, signs locally with `bitcoinjs-lib`, then submits the signed hex to our backend which calls `sendrawtransaction`.
3. WIF is held only in component state and wiped on submit/unmount.

**Issuer-only enforcement**: `omni_getproperty` returns the issuer address; we compare it to the pasted WIF's derived address before allowing the mint/burn screen to submit. The node also rejects mismatched signers, so this is belt-and-suspenders.

---

## Technical design

**Stack additions**
- `bitcoinjs-lib` + `ecpair` + `tiny-secp256k1` for WIF parsing, address derivation, and tx signing in the browser. (Pure JS, Worker-safe for server use too.)
- Lovable Cloud enabled only to store **secrets** (`TEXIT_RPC_URL`, `TEXIT_RPC_USER`, `TEXIT_RPC_PASS`) and optionally cache the token list. No user table needed.
- TEXITcoin network params (pubKeyHash, scriptHash, wif, bech32) — copied verbatim from the TEXITcoin.org project.

**Server functions** (`src/lib/omni.functions.ts`, thin wrappers; secrets read inside `.handler()`)
- `listTokens()` → `omni_listproperties` + parallel `omni_getproperty` for each.
- `getToken(id)` → `omni_getproperty` + recent `omni_getwallettransactions`-style scan.
- `getBalance(address, id?)` → `omni_getallbalancesforaddress` or single `omni_getbalance`.
- `getUtxos(address)` → `scantxoutset` / Esplora fallback for inputs to spend.
- `createPayload({ kind, ...args })` → routes to `omni_createpayload_issuancemanaged`, `_grant`, `_revoke`, `_simplesend`. Returns hex.
- `broadcast(signedHex)` → `sendrawtransaction`. Validates hex shape only.
- `decodeTx(hex)` → `omni_decodetransaction` for the "preview before sign" step.

All of these are unauthenticated server fns — they only proxy read-only / broadcast RPC, no privileged actions. The actual authority is the WIF held by the user.

**Client signing helper** (`src/lib/tx-builder.ts`)
- `buildOmniTx({ wif, payloadHex, utxos, changeAddress, feeRate, recipientAddress? })` → returns signed raw hex.
- Always prepends `"omni"` (4 bytes) + payload into a single `OP_RETURN`; never the legacy `omni + 0x00 0x00 + payload` pattern (documented footgun in the TEXITcoin.org build notes).
- For mint/burn: recipient = issuer address (self). For send: recipient = user-supplied.

**Routes** (TanStack file-based)
```
src/routes/
  __root.tsx           (header w/ nav, footer)
  index.tsx            (token list)
  token.$id.tsx        (token detail + balance lookup)
  token.$id.mint.tsx
  token.$id.burn.tsx
  address.$addr.tsx
  create.tsx
  send.tsx
  api/...              (none needed beyond server fns)
```
Each route defines its own `head()` meta. Loaders use TanStack Query (`ensureQueryData` + `useSuspenseQuery`).

**Design direction**
Terminal/explorer aesthetic — mono-spaced data, dense tables, dark by default with a single warm accent (TEXIT orange). Think mempool.space crossed with etherscan, not a SaaS dashboard.

---

## Security & footguns the plan addresses

- WIF never sent to server — only the signed raw transaction is.
- WIF input field is `type="password"`, autocomplete off, cleared on unmount and after successful broadcast.
- Big red "this key controls real funds" warning above every WIF field.
- Server fns validate input with Zod and never log raw hex or addresses with PII context.
- Issuer-check on the client before allowing mint/burn submit; node enforces the real check.
- `grantdata` memo capped at 60 bytes (OP_RETURN 80-byte limit).
- Secrets (`TEXIT_RPC_*`) read inside `.handler()` only — never at module scope.

---

## Out of scope for v1

- No custodial wallets, no key generation, no seed-phrase UX.
- No fixed (immutable) token creation — managed only, since mint/burn is the headline feature. Easy to add later (`omni_createpayload_issuancefixed`).
- No realtime tx confirmations stream — explorer reads on demand + a manual refresh button.
- No multi-sig, no DEx (`omni_sendtrade`), no crowdsale (`omni_sendsto`).

---

## Build order

1. Enable Lovable Cloud (just for secrets) and ask for `TEXIT_RPC_URL`, `TEXIT_RPC_USER`, `TEXIT_RPC_PASS`.
2. Copy TEXITcoin network params + relevant snippets from `TEXITcoin.org/src/routes/build.tsx`.
3. Install `bitcoinjs-lib`, `ecpair`, `tiny-secp256k1`.
4. Build server fns + a tiny `rpc()` helper.
5. Build explorer routes (list, token detail, address lookup).
6. Build `tx-builder.ts` + Create/Mint/Burn/Send flows with the WIF-paste UX.
7. Polish: empty/error states, copy-to-clipboard everywhere, mobile layout, terminal-style design pass.
