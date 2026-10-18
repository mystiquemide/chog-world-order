"use client";

import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import type { Address } from "viem";
import { gameAbi } from "./abi";
import { DECAY, GAME, type Mode } from "./config";

export type District = {
  hexId: bigint;
  cell: string;
  tokenId: number;
  tagColor: number;
  fortify: number;
  refreshedAt: number;
  heldSince: number;
  settledAt: number;
  strength: number;
};

export type Player = {
  tokenId: number;
  power: number;
  tagColor: number;
  settledSeconds: number;
  bonusUntil: number;
  lastRaidAt: number;
};

export type LastSeason = { season: number; start: number; end: number; paid: boolean; seconds: Map<number, number> };

export type GameState = {
  address: Address;
  chog: Address;
  chogToken: Address;
  season: number;
  seasonStart: number;
  seasonEnd: number;
  paused: boolean;
  districts: District[];
  players: Map<number, Player>;
  last?: LastSeason;
};

const PAGE = 400n;

export const cellOf = (hexId: bigint) => hexId.toString(16);
export const hexIdOf = (cell: string) => BigInt(`0x${cell}`);
export const nowSec = () => Math.floor(Date.now() / 1000);

export function useGameState(mode: Mode) {
  const client = usePublicClient();
  const address = GAME[mode];
  return useQuery({
    queryKey: ["game", mode, address],
    enabled: !!client && !!address,
    refetchInterval: 5_000,
    queryFn: async (): Promise<GameState> => {
      const game = { address: address!, abi: gameAbi } as const;
      const [hexCount, playerCount, season, seasonStart, seasonEnd, chog, chogToken, paused] = await client!.multicall({
        allowFailure: false,
        contracts: [
          { ...game, functionName: "hexCount" },
          { ...game, functionName: "playerCount" },
          { ...game, functionName: "season" },
          { ...game, functionName: "seasonStart" },
          { ...game, functionName: "seasonEnd" },
          { ...game, functionName: "chog" },
          { ...game, functionName: "chogToken" },
          { ...game, functionName: "paused" },
        ],
      });
      const pages = (total: bigint) => Array.from({ length: Number((total + PAGE - 1n) / PAGE) }, (_, i) => BigInt(i) * PAGE);
      const [hexPages, playerPages] = await Promise.all([
        client!.multicall({
          allowFailure: false,
          contracts: pages(hexCount).map((o) => ({ ...game, functionName: "getHexes", args: [o, PAGE] }) as const),
        }),
        client!.multicall({
          allowFailure: false,
          contracts: pages(playerCount).map((o) => ({ ...game, functionName: "getPlayers", args: [o, PAGE] }) as const),
        }),
      ]);
      const districts = hexPages.flat().map((h) => ({
        hexId: h.hexId,
        cell: cellOf(h.hexId),
        tokenId: h.tokenId,
        tagColor: h.tagColor,
        fortify: h.fortify,
        refreshedAt: Number(h.refreshedAt),
        heldSince: Number(h.heldSince),
        settledAt: Number(h.settledAt),
        strength: Number(h.strength),
      }));
      let last: LastSeason | undefined;
      if (season > 1n) {
        const prev = season - 1n;
        const [[start, end, paid], secPages] = await Promise.all([
          client!.multicall({
            allowFailure: false,
            contracts: [
              { ...game, functionName: "seasonStartOf", args: [prev] },
              { ...game, functionName: "seasonEndOf", args: [prev] },
              { ...game, functionName: "seasonPaid", args: [prev] },
            ],
          }),
          client!.multicall({
            allowFailure: false,
            contracts: pages(playerCount).map((o) => ({ ...game, functionName: "getSeasonSeconds", args: [prev, o, PAGE] }) as const),
          }),
        ]);
        const ids = playerPages.flat().map((p) => p.tokenId);
        const secs = secPages.flat();
        last = {
          season: Number(prev),
          start: Number(start),
          end: Number(end),
          paid,
          seconds: new Map(ids.map((id, i) => [id, Number(secs[i] ?? 0n)])),
        };
      }
      const players = new Map<number, Player>();
      for (const p of playerPages.flat()) {
        players.set(p.tokenId, {
          tokenId: p.tokenId,
          power: p.power,
          tagColor: p.tagColor,
          settledSeconds: Number(p.settledSeconds),
          bonusUntil: Number(p.bonusUntil),
          lastRaidAt: Number(p.lastRaidAt),
        });
      }
      return {
        address: address!,
        chog,
        chogToken,
        season: Number(season),
        seasonStart: Number(seasonStart),
        seasonEnd: Number(seasonEnd),
        paused,
        districts,
        players,
        last,
      };
    },
  });
}

/// Full strength a district had when last refreshed, used to show how far the paint has faded.
export function fullStrength(d: District, players: Map<number, Player>) {
  return (players.get(d.tokenId)?.power ?? 0) + d.fortify;
}

export function liveStrength(d: District, players: Map<number, Player>, now: number) {
  const age = now - d.refreshedAt;
  if (age >= DECAY) return 0;
  return Math.floor((fullStrength(d, players) * (DECAY - age)) / DECAY);
}

export function pendingSeconds(d: District, seasonStart: number, seasonEnd: number, now: number) {
  const from = Math.max(d.settledAt, seasonStart);
  const to = Math.min(now, d.refreshedAt + DECAY, seasonEnd);
  return Math.max(0, to - from);
}

export type Standing = { tokenId: number; tagColor: number; districts: number; points: number; seconds: number };

export function standings(state: GameState, now: number): Standing[] {
  const rows = new Map<number, Standing>();
  for (const p of state.players.values()) {
    rows.set(p.tokenId, { tokenId: p.tokenId, tagColor: p.tagColor, districts: 0, points: 0, seconds: p.settledSeconds });
  }
  for (const d of state.districts) {
    const row = rows.get(d.tokenId);
    if (!row) continue;
    row.seconds += pendingSeconds(d, state.seasonStart, state.seasonEnd, now);
    if (liveStrength(d, state.players, now) > 0) row.districts += 1;
  }
  return [...rows.values()]
    .map((r) => ({ ...r, points: Math.floor(r.seconds / 3600) }))
    .sort((a, b) => b.seconds - a.seconds || b.districts - a.districts || a.tokenId - b.tokenId);
}

export const pts = (seconds: number) => (seconds / 3600).toFixed(2);

export function duration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

/// Final standings for the season before this one: settled time plus any time not yet settled.
export function lastStandings(state: GameState, now: number) {
  const last = state.last;
  if (!last) return [];
  const rows = new Map(last.seconds);
  for (const d of state.districts) {
    const extra = pendingSeconds(d, last.start, last.end, now);
    if (extra > 0) rows.set(d.tokenId, (rows.get(d.tokenId) ?? 0) + extra);
  }
  return [...rows.entries()]
    .filter(([, seconds]) => seconds > 0)
    .map(([tokenId, seconds]) => ({ tokenId, seconds }))
    .sort((a, b) => b.seconds - a.seconds || a.tokenId - b.tokenId);
}
