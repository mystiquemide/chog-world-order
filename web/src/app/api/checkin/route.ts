import { NextResponse } from "next/server";
import { isAddress, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { isValidCell, latLngToCell } from "h3-js";
import { GAME, H3_RES, type Mode } from "@/lib/config";
import { chain } from "@/lib/chain";

export const runtime = "nodejs";

const EXPIRY_SECONDS = 600;
const LIMIT = 5;
const WINDOW_MS = 10 * 60 * 1000;
const hits = new Map<string, number[]>();

function limited(key: string) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > LIMIT;
}

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const { tokenId, cell, lat, lng, address, mode } = body ?? {};
  const game = GAME[(mode === "practice" ? "practice" : "live") as Mode];
  const key = process.env.CHECKIN_SIGNER_PRIVATE_KEY as Hex | undefined;

  if (!key || !game) return fail("Check-in is off right now.", 503);
  if (!Number.isInteger(tokenId) || tokenId < 1 || tokenId > 65535) return fail("Bad Chog ID.", 400);
  if (typeof cell !== "string" || !isValidCell(cell)) return fail("Bad district.", 400);
  if (typeof lat !== "number" || typeof lng !== "number" || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return fail("Bad location.", 400);
  }
  if (typeof address !== "string" || !isAddress(address)) return fail("Bad wallet address.", 400);
  if (limited(address.toLowerCase())) return fail("Too many check-ins. Try again in a few minutes.", 429);
  if (latLngToCell(lat, lng, H3_RES) !== cell) return fail("You're not inside this district.", 403);

  const expiry = BigInt(Math.floor(Date.now() / 1000) + EXPIRY_SECONDS);
  const nonce = BigInt(`0x${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex")}`);
  const sig = await privateKeyToAccount(key).signTypedData({
    domain: { name: "ChogWorldOrder", version: "1", chainId: chain.id, verifyingContract: game },
    types: {
      Checkin: [
        { name: "tokenId", type: "uint16" },
        { name: "hexId", type: "uint64" },
        { name: "expiry", type: "uint64" },
        { name: "nonce", type: "uint256" },
      ],
    },
    primaryType: "Checkin",
    message: { tokenId, hexId: BigInt(`0x${cell}`), expiry, nonce },
  });

  return NextResponse.json({ expiry: expiry.toString(), nonce: nonce.toString(), sig });
}
