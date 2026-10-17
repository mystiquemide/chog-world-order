import { monad } from "viem/chains";

export const RPC_URL = process.env.NEXT_PUBLIC_MONAD_RPC_URL || "https://rpc.monad.xyz";
export const chain = {
  ...monad,
  rpcUrls: { default: { http: [RPC_URL] } },
};
export const EXPLORER = "https://monadscan.com";
export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const addressUrl = (address: string) => `${EXPLORER}/address/${address}`;
