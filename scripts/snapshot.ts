import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createPublicClient, http, parseAbi } from "viem";
import { CHOG_NFT, GATEWAYS, METADATA_DIR, RPC_URL, SUPPLY } from "./config";

const abi = parseAbi(["function tokenURI(uint256) view returns (string)"]);
const client = createPublicClient({ transport: http(RPC_URL, { retryCount: 5 }) });
const CONCURRENCY = 6;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Optional: a local copy of the metadata folder (for example from `ipfs get <cid>`).
const LOCAL_DIR = process.env.LOCAL_METADATA_DIR;

async function fetchJson(uri: string) {
  const path = uri.replace(/^ipfs:\/\//, "");
  if (LOCAL_DIR) {
    const local = resolve(LOCAL_DIR, path.split("/").slice(1).join("/"));
    if (existsSync(local)) return JSON.parse(readFileSync(local, "utf8"));
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    const gateway = GATEWAYS[attempt % GATEWAYS.length];
    try {
      const res = await fetch(`${gateway}/${path}`, { signal: AbortSignal.timeout(20_000) });
      const type = res.headers.get("content-type") ?? "";
      if (res.ok && type.includes("json")) return await res.json();
    } catch {}
    await sleep(500 * 2 ** Math.min(attempt, 4));
  }
  throw new Error(`failed to fetch ${uri}`);
}

async function snapshot(tokenId: number) {
  const file = resolve(METADATA_DIR, `${tokenId}.json`);
  if (existsSync(file)) return false;
  const uri = await client.readContract({ address: CHOG_NFT, abi, functionName: "tokenURI", args: [BigInt(tokenId)] });
  const metadata = await fetchJson(uri);
  writeFileSync(file, JSON.stringify({ tokenId, tokenURI: uri, ...metadata }, null, 2) + "\n");
  return true;
}

mkdirSync(METADATA_DIR, { recursive: true });
const queue = Array.from({ length: SUPPLY }, (_, i) => i + 1);
let fetched = 0;
const failed: number[] = [];
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      try {
        if (await snapshot(id)) {
          fetched++;
          if (fetched % 100 === 0) console.log(`fetched ${fetched}`);
        }
      } catch (err) {
        failed.push(id);
        console.warn((err as Error).message);
      }
    }
  }),
);
console.log(`done, ${fetched} new files, ${failed.length} failed, ${SUPPLY} tokens total`);
if (failed.length) {
  console.error(`rerun to retry: ${failed.sort((a, b) => a - b).join(", ")}`);
  process.exit(1);
}
