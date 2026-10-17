"use client";

import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import { parseAbi, type Address, type Hex } from "viem";

export type ProofEntry = { power: number; tagColor: number; proof: Hex[] };
export type StatEntry = { tokenId: number; power: number; tagColor: number; tier: string };

export const chogImage = (id: number) => `/chogs/${id}.webp`;

const nftAbi = parseAbi([
  "function totalSupply() view returns (uint256)",
  "function ownerOf(uint256) view returns (address)",
]);

export function useProofs() {
  return useQuery({
    queryKey: ["proofs"],
    staleTime: Infinity,
    queryFn: async () => (await (await fetch("/data/proofs.json")).json()) as { root: Hex; proofs: Record<string, ProofEntry> },
  });
}

export function useStats() {
  return useQuery({
    queryKey: ["stats"],
    staleTime: Infinity,
    queryFn: async () => {
      const list = (await (await fetch("/data/stats.json")).json()) as StatEntry[];
      return new Map(list.map((s) => [s.tokenId, s]));
    },
  });
}

/// The Chog contract isn't enumerable, so ownership is read with one multicall over every token ID.
export function useOwnedChogs(nft?: Address, owner?: Address) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["owned", nft, owner],
    enabled: !!client && !!nft && !!owner,
    refetchInterval: 30_000,
    queryFn: async () => {
      const supply = Number(await client!.readContract({ address: nft!, abi: nftAbi, functionName: "totalSupply" }));
      const ids = Array.from({ length: supply }, (_, i) => i + 1);
      const owners = await client!.multicall({
        allowFailure: true,
        batchSize: 32_768,
        contracts: ids.map((id) => ({ address: nft!, abi: nftAbi, functionName: "ownerOf", args: [BigInt(id)] }) as const),
      });
      const me = owner!.toLowerCase();
      return ids.filter((_, i) => owners[i].status === "success" && String(owners[i].result).toLowerCase() === me);
    },
  });
}
