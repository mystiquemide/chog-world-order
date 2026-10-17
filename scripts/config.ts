import { resolve } from "node:path";

export const RPC_URL = process.env.MONAD_RPC_URL ?? "https://rpc.monad.xyz";
export const CHOG_NFT = "0xc96d31f8626c6d03fae5dcd3d61e3fb9f4a73763" as const;
export const SUPPLY = 1969;
export const GATEWAYS = [
  process.env.IPFS_GATEWAY ?? "https://gateway.pinata.cloud/ipfs",
  "https://ipfs.io/ipfs",
  "https://dweb.link/ipfs",
];
export const DATA_DIR = resolve(import.meta.dirname, "../data");
export const METADATA_DIR = resolve(DATA_DIR, "metadata");
