"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount, usePublicClient, useReadContract } from "wagmi";
import { erc20Abi, formatEther, getAbiItem } from "viem";
import { gameAbi } from "@/lib/abi";
import { addressUrl, txUrl } from "@/lib/chain";
import { useOwnedChogs } from "@/lib/chogs";
import { CHOG_MARKET, GAME, START_CELL, type Mode } from "@/lib/config";
import { cellOf, duration, lastStandings, liveStrength, nowSec, pts, standings, useGameState, type GameState } from "@/lib/game";
import { ChogImg } from "./ChogImg";
import { Modal } from "./Modal";
import { Sheet, type RaidResult } from "./Sheet";

const DistrictMap = dynamic(() => import("./DistrictMap").then((m) => m.DistrictMap), { ssr: false });

const bar = "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-line px-2.5 min-[400px]:px-3 text-xs font-semibold hover:border-chrome md:min-h-9";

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
  const [help, setHelp] = useState(false);
  const [seasonInfo, setSeasonInfo] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (!localStorage.getItem("cwo-howto")) setHelp(true);
  }, []);
  const closeHelp = () => {
    localStorage.setItem("cwo-howto", "1");
    setHelp(false);
  };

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

  useEffect(() => {
    if (started.current || !s) return;
    started.current = true;
    if (params.get("cell")) return;
    const t = nowSec();
    const live = s.districts.filter((d) => liveStrength(d, s.players, t) > 0).sort((a, b) => b.heldSince - a.heldSince);
    const pick = live.find((d) => mine.has(d.tokenId)) ?? live[0];
    setFocus({ cell: pick?.cell ?? START_CELL, key: 1 });
  }, [s, mine, params]);

  const left = s ? s.seasonEnd - now : 0;
  const rows = s ? standings(s, now).slice(0, 20) : [];
  const q = mode === "practice" ? "?mode=practice" : "";

  return (
    <main className="fixed inset-0 flex flex-col overflow-hidden">
      <div className="relative min-h-0 flex-1">
        <DistrictMap state={s} mine={mine} selected={cell} focus={focus} onSelect={setCell} />
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col">
        {mode === "practice" && (
          <div className="pointer-events-auto bg-chrome px-4 py-1 text-center font-display text-[11px] uppercase">
            Practice map<span className="hidden sm:inline">. Test Chogs, not the real game</span>. <Link href="/" className="inline-block py-1 underline">Real map</Link>
          </div>
        )}
        <header className="pointer-events-auto flex flex-wrap items-center gap-2 bg-bg/80 px-3 py-2 backdrop-blur">
          <Link href={mode === "practice" ? "/practice" : "/"} className="mr-auto flex min-h-11 items-center gap-2" aria-label="Chog World Order home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="" width={28} height={28} />
            <span className="hidden font-display text-xs uppercase min-[360px]:inline sm:text-sm">Chog World Order</span>
          </Link>
          <nav className="order-last flex w-full min-w-0 gap-2 md:order-none md:w-auto">
            <button className={`${bar} min-w-0 flex-1 font-mono uppercase md:flex-none`} onClick={() => setSeasonInfo(true)} disabled={!s} aria-label="Season details">
              {s ? (
                <span>
                  <span className="min-[400px]:hidden">S{s.season}</span>
                  <span className="hidden min-[400px]:inline">Season {s.season}</span>
                  {left > 0 ? ` . ${duration(left)}` : " . ended"}
                </span>
              ) : GAME[mode] ? "Loading" : "Preseason"}
            </button>
            <button className={bar} onClick={() => setHelp(true)} aria-label="How to play">
              <span className="min-[400px]:hidden">Help</span>
              <span className="hidden min-[400px]:inline">How to play</span>
            </button>
            <button className={bar} onClick={() => setBoard((b) => !b)} aria-expanded={board}>Leaderboard</button>
          </nav>
          <Wallet />
        </header>
      </div>

      <div className="pointer-events-none absolute right-3 top-40 z-10 flex w-72 flex-col gap-2 md:top-28">
        {alerts.toasts.map((t) => (
          <div key={t.id} className={`pointer-events-auto rounded-xl border bg-panel p-3 text-sm ${t.loss ? "border-loss" : "border-line"}`}>
            <p className={t.loss ? "text-loss" : ""}>{t.text}</p>
            <div className="mt-1 flex gap-3 text-xs">
              <button className="min-h-11 text-chrome md:min-h-8" onClick={() => flyTo(t.cell)}>Show</button>
              <button className="min-h-11 text-muted md:min-h-8" onClick={() => alerts.dismiss(t.id)}>Dismiss</button>
            </div>
          </div>
        ))}
      </div>

      {board && (
        <div className="absolute inset-x-3 top-40 z-20 max-h-[55vh] overflow-y-auto rounded-xl border border-line bg-panel p-3 md:left-auto md:top-28 md:w-80">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-sm uppercase">Leaderboard</h2>
            <button className="min-h-11 px-2 text-xs text-muted md:min-h-8" onClick={() => setBoard(false)}>Close</button>
          </div>
          {rows.length === 0 ? (
            <p className="text-sm text-muted">No Chog holds turf yet this season.</p>
          ) : (
            <ol className="space-y-1">
              {rows.map((r, i) => (
                <li key={r.tokenId}>
                  <Link href={`/chog/${r.tokenId}${q}`} className="flex min-h-11 items-center gap-3 rounded-lg p-1 hover:bg-line">
                    <span className="w-5 font-mono text-xs text-muted">{i + 1}</span>
                    <ChogImg id={r.tokenId} color={r.tagColor} size={28} />
                    <span className="flex-1 font-mono text-sm">#{r.tokenId}</span>
                    <span className="font-mono text-xs text-muted">{r.districts} dist</span>
                    <span className="w-20 text-right font-mono text-sm">{pts(r.seconds)} pts</span>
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

      {help && <HowTo mode={mode} onClose={closeHelp} />}
      {seasonInfo && s && <SeasonInfo mode={mode} state={s} now={now} onClose={() => setSeasonInfo(false)} />}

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
                Attack {result.attack.toString()} vs Defense {result.defense.toString()}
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

function Wallet() {
  const cls = "inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-4 text-xs font-semibold md:min-h-9";
  return (
    <ConnectButton.Custom>
      {({ account, chain, mounted, openAccountModal, openChainModal, openConnectModal }) => {
        if (!mounted || !account) {
          return <button className={`${cls} bg-chrome`} onClick={openConnectModal} aria-hidden={!mounted}>Connect</button>;
        }
        if (chain?.unsupported) return <button className={`${cls} bg-loss`} onClick={openChainModal}>Wrong network</button>;
        return <button className={`${cls} border border-line font-mono`} onClick={openAccountModal}>{account.displayName}</button>;
      }}
    </ConnectButton.Custom>
  );
}

function HowTo({ mode, onClose }: { mode: Mode; onClose: () => void }) {
  const steps = [
    [
      "Get in",
      mode === "practice"
        ? "Connect a wallet and mint a free practice Chog. Practice uses test Chogs and test $CHOG."
        : "The real map needs a Chog Genesis NFT in your wallet. No Chog? Try the free practice map first.",
    ],
    ["Claim", "Tap an empty district and tag it with your Chog. Each district earns 1 point per hour you hold it."],
    ["Raid", "Tap a district held by another Chog and hold the raid button. Your attack vs their defense sets the odds. Win and the district is yours, with half its fortification."],
    ["Defend", "Paint fades to nothing over 3 days. Refresh it, spend $CHOG to make it tougher (spent $CHOG goes to the prize pool), or check in there in person for +25% power for 24h."],
    ["Win", "Seasons last 7 days. The top 3 Chogs on the leaderboard split the $CHOG prize pool 50/30/20. Tap the season timer for the details."],
  ];
  return (
    <Modal title="How to play" onClose={onClose}>
      <ol className="space-y-3">
        {steps.map(([title, text], i) => (
          <li key={title} className="flex gap-3">
            <span className="font-mono text-sm text-chrome">{i + 1}</span>
            <div>
              <p className="font-display text-sm uppercase">{title}</p>
              <p className="text-sm text-muted">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      {mode === "practice" ? (
        <p className="text-xs text-muted">Rival Chogs already hold districts here, so you can raid right away.</p>
      ) : (
        <div className="flex gap-2">
          <a className={`${bar} flex-1`} href={CHOG_MARKET} target="_blank" rel="noreferrer">Get a Chog</a>
          <Link className={`${bar} flex-1`} href="/practice" onClick={onClose}>Try practice</Link>
        </div>
      )}
      <button className="min-h-11 w-full rounded-full bg-chrome px-4 text-sm font-semibold text-text hover:brightness-110" onClick={onClose}>
        Got it
      </button>
    </Modal>
  );
}

function SeasonInfo({ mode, state, now, onClose }: { mode: Mode; state: GameState; now: number; onClose: () => void }) {
  const pool = useReadContract({ address: state.chogToken, abi: erc20Abi, functionName: "balanceOf", args: [state.address] });
  const ended = now >= state.seasonEnd;
  const unit = `${mode === "practice" ? "test " : ""}$CHOG`;
  const chog = (wei: bigint) => Number(formatEther(wei)).toLocaleString(undefined, { maximumFractionDigits: 2 });
  const fmt = (t: number) => new Date(t * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const rows: [string, React.ReactNode][] = [
    ["Started", fmt(state.seasonStart)],
    [ended ? "Ended" : "Ends", `${fmt(state.seasonEnd)}${ended ? "" : ` (in ${duration(state.seasonEnd - now)})`}`],
    ["Prize pool", pool.data !== undefined ? `${chog(pool.data)} ${unit}` : "..."],
    ["Paid places", "Top 3 by points"],
  ];
  const split = [5000n, 3000n, 2000n];
  const last = state.last;
  const winners = lastStandings(state, now).slice(0, 3);
  return (
    <Modal title={`Season ${state.season}`} onClose={onClose}>
      <dl className="space-y-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 text-sm">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right font-mono">{v}</dd>
          </div>
        ))}
      </dl>
      <ol className="space-y-1 rounded-lg border border-line p-3">
        {split.map((bps, i) => (
          <li key={i} className="flex justify-between font-mono text-sm">
            <span>{["1st", "2nd", "3rd"][i]} place</span>
            <span>
              {Number(bps) / 100}%{pool.data ? ` . ${chog((pool.data * bps) / 10_000n)} ${unit}` : ""}
            </span>
          </li>
        ))}
      </ol>
      {pool.data === 0n && (
        <p className="text-sm">The pool is empty right now, so this season pays nothing unless $CHOG is added before it ends.</p>
      )}
      {last && (
        <section className="space-y-1 rounded-lg border border-line p-3">
          <h3 className="text-sm font-semibold">Season {last.season} results{last.paid ? " . paid" : ""}</h3>
          {winners.length === 0 ? (
            <p className="text-sm text-muted">Nobody held a district last season.</p>
          ) : (
            <ol className="space-y-1">
              {winners.map((w, i) => (
                <li key={w.tokenId} className="flex justify-between font-mono text-sm">
                  <Link className="underline" href={`/chog/${w.tokenId}${mode === "practice" ? "?mode=practice" : ""}`}>
                    {["1st", "2nd", "3rd"][i]} . Chog #{w.tokenId}
                  </Link>
                  <span>{pts(w.seconds)} pts</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      <ul className="list-disc space-y-2 pl-4 text-sm text-muted">
        <li>Every live district earns its Chog 1 point per hour. Faded districts stop earning.</li>
        <li>When the timer runs out, the leaderboard locks and anyone can start the next season onchain.</li>
        <li>In the 3 days after a season ends, the owner calls payWinners once. The contract pays 50/30/20 of the pool and rejects winners that aren&apos;t in points order. Anyone can check the result onchain.</li>
        <li>The pool is all $CHOG held by the game contract. $CHOG spent on fortifying goes into it and can&apos;t be withdrawn.</li>
        {mode === "practice" && <li>Practice prizes are test $CHOG with no value.</li>}
      </ul>
      <a className="block font-mono text-xs text-chrome" href={addressUrl(state.address)} target="_blank" rel="noreferrer">
        Game contract on Monadscan
      </a>
    </Modal>
  );
}
