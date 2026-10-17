"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount, usePublicClient } from "wagmi";
import { getAbiItem } from "viem";
import { gameAbi } from "@/lib/abi";
import { txUrl } from "@/lib/chain";
import { useOwnedChogs } from "@/lib/chogs";
import { GAME, type Mode } from "@/lib/config";
import { cellOf, duration, nowSec, standings, useGameState } from "@/lib/game";
import { ChogImg } from "./ChogImg";
import { Sheet, type RaidResult } from "./Sheet";

const DistrictMap = dynamic(() => import("./DistrictMap").then((m) => m.DistrictMap), { ssr: false });

type Toast = { id: string; text: string; cell: string; loss: boolean };

function useNow() {
  const [now, setNow] = useState(nowSec);
  useEffect(() => {
    const t = setInterval(() => setNow(nowSec()), 1_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function useRaidAlerts(mode: Mode, mine: Set<number>) {
  const client = usePublicClient();
  const game = GAME[mode];
  const [toasts, setToasts] = useState<Toast[]>([]);
  const last = useRef<bigint>(0n);
  const mineRef = useRef(mine);
  mineRef.current = mine;

  useEffect(() => {
    if (!client || !game) return;
    let stop = false;
    const event = getAbiItem({ abi: gameAbi, name: "RaidResolved" });
    const poll = async () => {
      try {
        const latest = await client.getBlockNumber();
        // Public Monad RPC caps eth_getLogs at 100 blocks.
        const from = last.current === 0n ? latest : last.current + 1n > latest - 99n ? last.current + 1n : latest - 99n;
        if (from <= latest && last.current !== 0n) {
          const logs = await client.getLogs({ address: game, event, fromBlock: from, toBlock: latest });
          const fresh = logs
            .filter((l) => l.args.won)
            .map((l) => {
              const lost = mineRef.current.has(l.args.defender!);
              return {
                id: `${l.transactionHash}-${l.logIndex}`,
                cell: cellOf(l.args.hexId!),
                loss: lost,
                text: lost
                  ? `Chog #${l.args.attacker} took your district. Take it back.`
                  : `Chog #${l.args.attacker} painted over Chog #${l.args.defender}.`,
              };
            });
          if (!stop && fresh.length) setToasts((t) => [...fresh, ...t].slice(0, 3));
        }
        last.current = latest;
      } catch {
        // Next poll retries.
      }
    };
    void poll();
    const t = setInterval(poll, 5_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [client, game]);

  const dismiss = (id: string) => setToasts((t) => t.filter((x) => x.id !== id));
  return { toasts, dismiss };
}

export function Game({ mode }: { mode: Mode }) {
  const params = useSearchParams();
  const { address } = useAccount();
  const state = useGameState(mode);
  const owned = useOwnedChogs(state.data?.chog, address);
  const now = useNow();
  const [cell, setCell] = useState<string | undefined>(params.get("cell") ?? undefined);
  const [focus, setFocus] = useState<{ cell: string; key: number } | undefined>(() => {
    const c = params.get("cell");
    return c ? { cell: c, key: 0 } : undefined;
  });
  const [chog, setChog] = useState<number>();
  const [board, setBoard] = useState(false);
  const [result, setResult] = useState<RaidResult>();

  const ownedIds = useMemo(() => owned.data ?? [], [owned.data]);
  const mine = useMemo(() => new Set(ownedIds), [ownedIds]);
  const alerts = useRaidAlerts(mode, mine);

  useEffect(() => {
    if (ownedIds.length && (chog === undefined || !ownedIds.includes(chog))) setChog(ownedIds[0]);
  }, [ownedIds, chog]);

  const flyTo = (c: string) => {
    setCell(c);
    setFocus({ cell: c, key: Date.now() });
  };

  const s = state.data;
  const left = s ? s.seasonEnd - now : 0;
  const rows = s ? standings(s, now).slice(0, 20) : [];
  const q = mode === "practice" ? "?mode=practice" : "";

  return (
    <main className="fixed inset-0 overflow-hidden">
      <DistrictMap state={s} mine={mine} selected={cell} focus={focus} onSelect={setCell} />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col">
        {mode === "practice" && (
          <div className="pointer-events-auto bg-chrome px-4 py-1 text-center font-display text-[11px] uppercase">
            Practice map. Test Chogs, not the real game. <Link href="/" className="underline">Real map</Link>
          </div>
        )}
        <header className="pointer-events-auto flex items-center justify-between gap-2 bg-bg/80 px-3 py-2 backdrop-blur">
          <Link href={mode === "practice" ? "/practice" : "/"} className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="" width={28} height={28} />
            <span className="hidden font-display text-sm uppercase sm:inline">Chog World Order</span>
          </Link>
          <div className="font-mono text-xs uppercase text-muted">
            {s ? (left > 0 ? `Season ${s.season} . ${duration(left)}` : `Season ${s.season} . ending`) : GAME[mode] ? "loading" : "preseason"}
          </div>
          <div className="flex items-center gap-2">
            <button className="rounded-full border border-line px-3 py-1.5 text-xs font-semibold hover:border-chrome" onClick={() => setBoard((b) => !b)}>
              Board
            </button>
            <ConnectButton showBalance={false} chainStatus="icon" accountStatus="address" />
          </div>
        </header>
      </div>

      <div className="pointer-events-none absolute right-3 top-28 flex w-72 flex-col gap-2">
        {alerts.toasts.map((t) => (
          <div key={t.id} className={`pointer-events-auto rounded-xl border bg-panel p-3 text-sm ${t.loss ? "border-loss" : "border-line"}`}>
            <p className={t.loss ? "text-loss" : ""}>{t.text}</p>
            <div className="mt-2 flex gap-3 text-xs">
              <button className="text-chrome" onClick={() => flyTo(t.cell)}>Show</button>
              <button className="text-muted" onClick={() => alerts.dismiss(t.id)}>Dismiss</button>
            </div>
          </div>
        ))}
      </div>

      {board && (
        <div className="absolute right-3 top-16 z-10 max-h-[60vh] w-80 overflow-y-auto rounded-xl border border-line bg-panel p-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-sm uppercase">Top Chogs</h2>
            <button className="text-xs text-muted" onClick={() => setBoard(false)}>Close</button>
          </div>
          {rows.length === 0 ? (
            <p className="text-sm text-muted">No Chog holds turf yet this season.</p>
          ) : (
            <ol className="space-y-1">
              {rows.map((r, i) => (
                <li key={r.tokenId}>
                  <Link href={`/chog/${r.tokenId}${q}`} className="flex items-center gap-3 rounded-lg p-1 hover:bg-line">
                    <span className="w-5 font-mono text-xs text-muted">{i + 1}</span>
                    <ChogImg id={r.tokenId} color={r.tagColor} size={28} />
                    <span className="flex-1 font-mono text-sm">#{r.tokenId}</span>
                    <span className="font-mono text-xs text-muted">{r.districts} dist</span>
                    <span className="w-14 text-right font-mono text-sm">{r.points} pts</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      <Sheet
        mode={mode}
        state={s}
        owned={ownedIds}
        chog={chog}
        setChog={setChog}
        cell={cell}
        now={now}
        onResult={setResult}
        onFocus={flyTo}
      />

      {result && (
        <div className="absolute inset-x-0 bottom-0 z-20 p-4" onClick={() => setResult(undefined)}>
          <div className={`rounded-xl border bg-panel p-6 text-center ${result.won ? "splatter border-chrome" : "drip border-loss"}`}>
            <h2 className={`font-display text-3xl uppercase ${result.won ? "" : "text-loss"}`}>
              {result.won ? "Tagged" : result.expired ? "Paint dried" : "Washed off"}
            </h2>
            <p className="mt-2 text-sm text-muted">
              {result.won
                ? `Chog #${result.attacker} painted over Chog #${result.defender}.`
                : result.expired
                  ? "The raid waited past 256 blocks and counts as a loss."
                  : `Chog #${result.defender} held the district.`}
            </p>
            {!result.expired && (
              <p className="mt-2 font-mono text-lg">
                A {result.attack.toString()} vs D {result.defense.toString()}
              </p>
            )}
            <a className="mt-2 inline-block font-mono text-xs text-chrome" href={txUrl(result.hash)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
              tx {result.hash.slice(0, 10)}...
            </a>
            <p className="mt-3 text-xs text-muted">Tap to close</p>
          </div>
        </div>
      )}
    </main>
  );
}
