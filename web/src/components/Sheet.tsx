"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount, useBlockNumber, useReadContracts, useSwitchChain } from "wagmi";
import { gridDisk } from "h3-js";
import { encodeFunctionData, erc20Abi, formatEther, parseEventLogs, type Hex, type TransactionReceipt } from "viem";
import { gameAbi, mockChog20Abi, mockChogAbi } from "@/lib/abi";
import { chain, txUrl } from "@/lib/chain";
import { useProofs } from "@/lib/chogs";
import {
  BONUS_BPS,
  CHOG_MARKET,
  CHOG_PER_STRENGTH,
  CLAIM_COOLDOWN,
  DECAY,
  GAME,
  RAID_COOLDOWN,
  RAID_DELAY,
  RAID_WINDOW,
  REFRESH_COOLDOWN,
  START_CELL,
  tagColor,
  type Mode,
} from "@/lib/config";
import { duration, fullStrength, hexIdOf, liveStrength, pts, standings, type GameState } from "@/lib/game";
import { useTx } from "@/lib/tx";
import { ChogImg } from "./ChogImg";
import { Place } from "./Place";

export type RaidResult = { won: boolean; expired: boolean; attack: bigint; defense: bigint; hash: Hex; attacker: number; defender: number };

type Props = {
  mode: Mode;
  state?: GameState;
  owned: number[];
  chog?: number;
  setChog: (id: number) => void;
  cell?: string;
  now: number;
  onResult: (r: RaidResult) => void;
  onFocus: (cell: string) => void;
};

const btn = "inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold transition disabled:opacity-40 md:min-h-9";
const primary = `${btn} bg-chrome text-text hover:brightness-110`;
const ghost = `${btn} border border-line text-text hover:border-chrome`;

function TxStatus({ tx }: { tx: ReturnType<typeof useTx> }) {
  if (tx.status === "signing") return <p className="text-sm text-muted"><SprayCan /> Confirm in wallet</p>;
  if (tx.status === "pending") return <p className="text-sm text-muted"><SprayCan /> Painting...</p>;
  if (tx.status === "error") return <p className="text-sm text-loss">{tx.error}</p>;
  return null;
}

function SprayCan() {
  return (
    <svg className="spray-shake mr-1 align-[-2px]" width="12" height="14" viewBox="0 0 12 14" aria-hidden>
      <rect x="2" y="4" width="8" height="10" rx="2" fill="#836EF9" />
      <rect x="4" y="1" width="4" height="3" fill="#F4F1FA" />
    </svg>
  );
}

function StrengthBar({ value, full, color }: { value: number; full: number; color: string }) {
  const pct = full > 0 ? Math.min(100, (value / full) * 100) : 0;
  return (
    <div className="h-3 w-full overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color, opacity: 0.35 + 0.65 * (pct / 100) }} />
    </div>
  );
}

export function Sheet({ mode, state, owned, chog, setChog, cell, now, onResult, onFocus }: Props) {
  const { address, isConnected, chainId } = useAccount();
  const { switchChain } = useSwitchChain();
  const game = GAME[mode];
  const proofs = useProofs();
  const tx = useTx();
  const [fortifyPoints, setFortifyPoints] = useState(1);
  const [localError, setLocalError] = useState<string>();
  const [checking, setChecking] = useState(false);
  const [summary, setSummary] = useState(true);

  useEffect(() => {
    if (cell) setSummary(false);
  }, [cell]);
  const autoResolved = useRef<bigint>(0n);

  useEffect(() => {
    tx.reset();
    setLocalError(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cell, chog]);

  const d = cell ? state?.districts.find((x) => x.cell === cell) : undefined;
  const holder = d?.tokenId;
  const ready = !!game && chog !== undefined;

  const reads = useReadContracts({
    allowFailure: false,
    query: { enabled: ready && !!state && !!address, refetchInterval: 5_000 },
    contracts: [
      { address: game, abi: gameAbi, functionName: "lastClaimAt", args: [chog ?? 0] },
      { address: game, abi: gameAbi, functionName: "pendingRaid", args: [chog ?? 0] },
      { address: game, abi: gameAbi, functionName: "powerOf", args: [chog ?? 0] },
      { address: game, abi: gameAbi, functionName: "fortifyCap", args: [holder ?? 0] },
      { address: state?.chogToken, abi: erc20Abi, functionName: "allowance", args: [address!, game!] },
      { address: state?.chogToken, abi: erc20Abi, functionName: "balanceOf", args: [address!] },
    ],
  });
  const [lastClaimAt, pendingRaid, power, cap, allowance, balance] = reads.data ?? [];
  const pendingHex = pendingRaid?.[0] ?? 0n;
  const commitBlock = pendingRaid?.[1] ?? 0n;
  const { data: block } = useBlockNumber({ watch: commitBlock > 0n });

  const proofFor = (id: number) => proofs.data?.proofs[String(id)];
  const registerCall = (id: number): Hex[] => {
    if (state?.players.has(id)) return [];
    const p = proofFor(id);
    if (!p) throw new Error("This Chog isn't in the stats snapshot.");
    return [encodeFunctionData({ abi: gameAbi, functionName: "registerStats", args: [id, p.power, p.tagColor, p.proof] })];
  };

  const sendWithStats = async (id: number, call: Hex) => {
    let calls: Hex[];
    try {
      calls = [...registerCall(id), call];
    } catch (e) {
      setLocalError((e as Error).message);
      return;
    }
    return tx.send({ address: game!, abi: gameAbi, functionName: "multicall", args: [calls] });
  };

  const resolve = async () => {
    if (chog === undefined) return;
    const receipt = await tx.send({ address: game!, abi: gameAbi, functionName: "resolveRaid", args: [chog] });
    if (receipt) report(receipt);
  };

  const report = (receipt: TransactionReceipt) => {
    const [log] = parseEventLogs({ abi: gameAbi, eventName: "RaidResolved", logs: receipt.logs });
    if (!log) return;
    const a = log.args;
    onResult({ won: a.won, expired: a.expired, attack: a.attack, defense: a.defense, hash: receipt.transactionHash, attacker: a.attacker, defender: a.defender });
  };

  const raidReady = commitBlock > 0n && block !== undefined && block > commitBlock + RAID_DELAY;
  const raidExpired = raidReady && block! - (commitBlock + RAID_DELAY) > RAID_WINDOW;

  useEffect(() => {
    if (raidReady && !raidExpired && autoResolved.current !== commitBlock && !tx.busy) {
      autoResolved.current = commitBlock;
      void resolve();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raidReady, raidExpired, commitBlock]);

  if (!isConnected) {
    return (
      <Panel>
        <h2 className="font-display text-xl uppercase">Your Chog runs this city</h2>
        <ol className="space-y-1 text-sm text-muted">
          <li><span className="font-mono text-text">1</span> Claim a district</li>
          <li><span className="font-mono text-text">2</span> Raid rival Chogs</li>
          <li><span className="font-mono text-text">3</span> Defend it daily</li>
        </ol>
        {mode === "live" && (
          <p className="text-xs text-muted">
            The real map needs a Chog Genesis NFT.{" "}
            <a className="inline-block py-1 text-chrome underline" href={CHOG_MARKET} target="_blank" rel="noreferrer">Get a Chog</a> or try practice free.
          </p>
        )}
        <div className="flex gap-2">
          <ConnectButton.Custom>
            {({ openConnectModal }) => (
              <button className={primary} onClick={openConnectModal}>Connect wallet</button>
            )}
          </ConnectButton.Custom>
          {mode === "live" ? (
            <Link className={ghost} href="/practice">Try practice</Link>
          ) : (
            <Link className={ghost} href="/">Real map</Link>
          )}
        </div>
      </Panel>
    );
  }

  if (chainId !== chain.id) {
    return (
      <Panel>
        <p className="text-sm">Your wallet is on another network.</p>
        <button className={primary} onClick={() => switchChain({ chainId: chain.id })}>Switch to Monad</button>
      </Panel>
    );
  }

  if (!game) {
    return (
      <Panel>
        <h2 className="font-display text-lg uppercase">{mode === "live" ? "Opening soon" : "Practice opening soon"}</h2>
        <p className="text-sm text-muted">The game contract isn&apos;t deployed yet, so there&apos;s nothing to claim. The map is live to browse.</p>
      </Panel>
    );
  }

  const mintPractice = () => tx.send({ address: state!.chog, abi: mockChogAbi, functionName: "mint" });
  const faucet = () => tx.send({ address: state!.chogToken, abi: mockChog20Abi, functionName: "faucet" });
  const rows = state ? standings(state, now) : [];
  const me = rows.find((r) => r.tokenId === chog);
  const myPlayer = chog !== undefined ? state?.players.get(chog) : undefined;
  const bonusOn = !!myPlayer && myPlayer.bonusUntil > now;

  const picker = (
    <div className="space-y-2">
      {owned.length === 0 ? (
        mode === "live" ? (
          <div className="space-y-2">
            <p className="text-sm">You need a Chog Genesis NFT to hold turf here. There are 1,969, and each plays with the power and tag color from its traits.</p>
            <div className="flex flex-wrap gap-2">
              <a className={primary} href={CHOG_MARKET} target="_blank" rel="noreferrer">Get a Chog</a>
              <Link className={ghost} href="/practice">Try practice free</Link>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-sm">Mint a free practice Chog to start. Up to 3 per wallet.</p>
            <button className={primary} disabled={tx.busy || !state} onClick={mintPractice}>Mint practice Chog</button>
          </div>
        )
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-1">
          {owned.map((id) => {
            const p = proofFor(id);
            return (
              <button
                key={id}
                onClick={() => setChog(id)}
                className={`flex shrink-0 flex-col items-center gap-1 rounded-xl p-1 ${id === chog ? "bg-line" : ""}`}
                aria-label={`Play as Chog #${id}`}
                aria-pressed={id === chog}
              >
                <ChogImg id={id} color={p?.tagColor} size={44} />
                <span className="font-mono text-[11px]">#{id}</span>
                <span className="font-mono text-[10px] text-muted">{p?.power ?? "?"}</span>
              </button>
            );
          })}
        </div>
      )}
      {chog !== undefined && (
        <p className="font-mono text-xs text-muted">
          Power <span className="text-text">{power?.toString() ?? proofFor(chog)?.power ?? "?"}</span>
          {bonusOn && <span className="text-text"> (+25%)</span>} . {me?.districts ?? 0} districts .{" "}
          <span className="text-text">{pts(me?.seconds ?? 0)}</span> pts
        </p>
      )}
      {mode === "practice" && owned.length > 0 && (
        <div className="flex gap-2">
          {owned.length < 3 && <button className={ghost} disabled={tx.busy} onClick={mintPractice}>Mint another</button>}
          <button className={ghost} disabled={tx.busy} onClick={faucet}>Get test $CHOG</button>
        </div>
      )}
    </div>
  );

  const myTurf = state ? state.districts.filter((x) => owned.includes(x.tokenId) && liveStrength(x, state.players, now) > 0) : [];
  const rivals = state ? state.districts.filter((x) => !owned.includes(x.tokenId) && liveStrength(x, state.players, now) > 0) : [];
  const findRival = () => {
    const pick = rivals[Math.floor(Math.random() * rivals.length)];
    if (pick) onFocus(pick.cell);
  };
  const findEmpty = () => {
    const live = state ? state.districts.filter((x) => liveStrength(x, state.players, now) > 0) : [];
    const taken = new Set(live.map((x) => x.cell));
    const near = (myTurf.length ? myTurf : live).flatMap((x) => gridDisk(x.cell, 2));
    const open = (near.length ? near : gridDisk(START_CELL, 1)).filter((c) => !taken.has(c));
    const pick = open[Math.floor(Math.random() * open.length)];
    if (pick) onFocus(pick);
  };

  let action: React.ReactNode = (
    <div className="space-y-2">
      {myTurf.length > 0 ? (
        <div className="space-y-1">
          <h3 className="font-display text-xs uppercase text-muted">Your turf</h3>
          {myTurf.slice(0, 5).map((x) => (
            <button key={x.cell} className="flex min-h-11 w-full items-center gap-2 rounded-lg p-1 text-left hover:bg-line" onClick={() => onFocus(x.cell)}>
              <ChogImg id={x.tokenId} color={x.tagColor} size={24} />
              <span className="flex-1 truncate text-xs">#{x.tokenId} . <Place cell={x.cell} /></span>
              <span className="font-mono text-xs text-muted">fades in {duration(x.refreshedAt + DECAY - now)}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">Pick a district to claim. Tap any hexagon on the map, or let us find one.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <button className={myTurf.length ? ghost : primary} onClick={findEmpty}>Find an empty district</button>
        {rivals.length > 0 && <button className={ghost} onClick={findRival}>Find a rival to raid</button>}
      </div>
    </div>
  );

  if (commitBlock > 0n && chog !== undefined) {
    const left = block !== undefined ? Number(commitBlock + RAID_DELAY + 1n - block) : undefined;
    action = (
      <div className="space-y-2">
        <h3 className="font-display text-sm uppercase">Raid pending</h3>
        {raidExpired ? (
          <p className="text-sm text-muted">The raid waited too long and counts as a loss. Resolve it to clear your Chog.</p>
        ) : (
          <p className="text-sm text-muted"><SprayCan /> Paint drying{left !== undefined && left > 0 ? `, ${left} blocks` : ""}</p>
        )}
        <div className="flex gap-2">
          <button className={primary} disabled={!raidReady || tx.busy} onClick={resolve}>Resolve</button>
          <button className={ghost} onClick={() => onFocus(pendingHex.toString(16))}>Show district</button>
        </div>
      </div>
    );
  } else if (cell && state) {
    const strength = d ? liveStrength(d, state.players, now) : 0;
    const tag = d ? tagColor(d.tagColor) : "#2B2440";

    if (!d || strength === 0) {
      const wait = lastClaimAt !== undefined ? Number(lastClaimAt) + CLAIM_COOLDOWN - now : 0;
      action = (
        <div className="space-y-2">
          {d ? (
            <div className="flex items-center gap-3 opacity-50">
              <ChogImg id={d.tokenId} color={d.tagColor} size={36} />
              <p className="text-sm">Abandoned. Chog #{d.tokenId}&apos;s paint faded. Take it.</p>
            </div>
          ) : (
            <p className="text-sm">Nobody owns this district. Tag it.</p>
          )}
          {state.paused ? (
            <p className="text-sm text-muted">The game is paused.</p>
          ) : wait > 0 ? (
            <p className="text-sm text-muted">Your Chog needs {duration(wait)} to reload.</p>
          ) : (
            <button
              className={primary}
              disabled={tx.busy || chog === undefined}
              onClick={() => sendWithStats(chog!, encodeFunctionData({ abi: gameAbi, functionName: "claim", args: [chog!, hexIdOf(cell)] }))}
            >
              Claim
            </button>
          )}
        </div>
      );
    } else if (owned.includes(d.tokenId)) {
      const full = fullStrength(d, state.players);
      const refreshWait = d.refreshedAt + REFRESH_COOLDOWN - now;
      const room = cap !== undefined ? Math.max(0, Number(cap) - d.fortify) : 0;
      const points = Math.max(1, Math.min(fortifyPoints, room || 1));
      const cost = BigInt(points) * CHOG_PER_STRENGTH;
      const needsApproval = allowance !== undefined && allowance < cost;
      const checkin = async () => {
        setLocalError(undefined);
        setChecking(true);
        try {
          const pos = await new Promise<GeolocationPosition>((ok, no) =>
            navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: true, timeout: 15_000 }),
          );
          const res = await fetch("/api/checkin", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ tokenId: d.tokenId, cell, lat: pos.coords.latitude, lng: pos.coords.longitude, address, mode }),
          });
          const body = await res.json();
          if (!res.ok) throw new Error(body.error ?? "Check-in failed.");
          await tx.send({
            address: game,
            abi: gameAbi,
            functionName: "checkin",
            args: [d.tokenId, hexIdOf(cell), BigInt(body.expiry), BigInt(body.nonce), body.sig],
          });
        } catch (e) {
          setLocalError(e instanceof GeolocationPositionError ? "Location access is needed to check in." : (e as Error).message);
        } finally {
          setChecking(false);
        }
      };
      action = (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <ChogImg id={d.tokenId} color={d.tagColor} size={40} />
            <div className="flex-1 space-y-1">
              <p className="text-sm">Your turf. Chog #{d.tokenId}</p>
              <StrengthBar value={strength} full={full} color={tag} />
              <p className="font-mono text-xs text-muted">Strength {strength}/{full} . held {duration(now - d.heldSince)} . fades in {duration(d.refreshedAt + DECAY - now)}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className={primary}
              disabled={tx.busy || refreshWait > 0}
              onClick={() => tx.send({ address: game, abi: gameAbi, functionName: "refresh", args: [d.tokenId, hexIdOf(cell)] })}
            >
              {refreshWait > 0 ? `Refresh in ${duration(refreshWait)}` : "Refresh paint"}
            </button>
            <button className={ghost} disabled={tx.busy || checking} onClick={checkin}>
              {checking ? "Locating..." : "Check in here"}
            </button>
          </div>
          {room > 0 ? (
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={room}
                  value={points}
                  onChange={(e) => setFortifyPoints(Number(e.target.value) || 1)}
                  className="w-16 rounded-lg border border-line bg-bg px-2 py-1 font-mono text-sm"
                />
                <span className="text-xs text-muted">strength for {formatEther(cost)} $CHOG</span>
                {needsApproval ? (
                  <button
                    className={ghost}
                    disabled={tx.busy}
                    onClick={() => tx.send({ address: state.chogToken, abi: erc20Abi, functionName: "approve", args: [game, cost] })}
                  >
                    1 Approve
                  </button>
                ) : (
                  <button
                    className={ghost}
                    disabled={tx.busy || (balance !== undefined && balance < cost)}
                    onClick={() => tx.send({ address: game, abi: gameAbi, functionName: "fortify", args: [d.tokenId, hexIdOf(cell), cost] })}
                  >
                    {allowance !== undefined && allowance > 0n ? "2 Fortify" : "Fortify"}
                  </button>
                )}
              </div>
              <p className="font-mono text-[11px] text-muted">
                Fortify room {room} . balance {balance !== undefined ? formatEther(balance) : "?"} $CHOG
              </p>
              <p className="text-[11px] text-muted">Spent $CHOG goes to the prize pool and can&apos;t be withdrawn.</p>
            </div>
          ) : (
            <p className="text-xs text-muted">Fortified to the cap.</p>
          )}
          <p className="text-[11px] text-muted">Check-in trusts your phone&apos;s location. It gives +25% power for 24h, nothing more.</p>
        </div>
      );
    } else {
      const defenderBonus = (state.players.get(d.tokenId)?.bonusUntil ?? 0) > now;
      const defense = defenderBonus ? Math.floor((strength * BONUS_BPS) / 10_000) : strength;
      const attack = power !== undefined ? Number(power) : (chog !== undefined ? proofFor(chog)?.power ?? 0 : 0);
      const odds = attack + defense > 0 ? Math.round((attack / (attack + defense)) * 100) : 0;
      const raidWait = myPlayer ? myPlayer.lastRaidAt + RAID_COOLDOWN - now : 0;
      action = (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <ChogImg id={d.tokenId} color={d.tagColor} size={40} />
            <div className="flex-1 space-y-1">
              <p className="text-sm">Chog #{d.tokenId} holds this district</p>
              <StrengthBar value={strength} full={fullStrength(d, state.players)} color={tag} />
              <p className="font-mono text-xs text-muted">
                Attack {attack} vs Defense {defense} . {odds}% to win
              </p>
            </div>
          </div>
          {state.paused ? (
            <p className="text-sm text-muted">The game is paused.</p>
          ) : raidWait > 0 ? (
            <p className="text-sm text-muted">Your Chog needs {duration(raidWait)} to reload.</p>
          ) : (
            <HoldButton
              disabled={tx.busy || chog === undefined}
              onCommit={() => sendWithStats(chog!, encodeFunctionData({ abi: gameAbi, functionName: "commitRaid", args: [chog!, hexIdOf(cell)] }))}
            />
          )}
        </div>
      );
    }
  }

  return (
    <Panel>
      {owned.length > 0 && (
        <button className="-my-2 flex min-h-11 w-full items-center justify-between gap-2 text-left md:hidden" onClick={() => setSummary((o) => !o)} aria-expanded={summary}>
          <span className="font-mono text-xs text-muted">
            {chog !== undefined ? `Chog #${chog} . ${me?.districts ?? 0} districts . ${pts(me?.seconds ?? 0)} pts` : "Your Chogs"}
          </span>
          <span className="text-xs font-semibold text-chrome">{summary ? "Hide" : "Show"}</span>
        </button>
      )}
      <div className={summary || owned.length === 0 ? "" : "hidden md:block"}>{picker}</div>
      <div className="space-y-2 border-t border-line pt-3">
        {cell && commitBlock === 0n && (
          <p className="text-xs uppercase tracking-wide text-muted">
            <Place cell={cell} />
          </p>
        )}
        {action}
      </div>
      <TxStatus tx={tx} />
      {localError && <p className="text-sm text-loss">{localError}</p>}
      {tx.status === "done" && tx.hash && (
        <a className="font-mono text-xs text-chrome" href={txUrl(tx.hash)} target="_blank" rel="noreferrer">
          tx {tx.hash.slice(0, 10)}...
        </a>
      )}
    </Panel>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="pointer-events-auto relative z-10 max-h-[45vh] shrink-0 space-y-3 overflow-y-auto rounded-t-xl border border-line bg-panel p-4 md:absolute md:bottom-4 md:left-4 md:max-h-[60vh] md:w-[420px] md:rounded-xl">
      {children}
    </div>
  );
}

function HoldButton({ disabled, onCommit }: { disabled: boolean; onCommit: () => void }) {
  const [progress, setProgress] = useState(0);
  const start = useRef<number | null>(null);
  const frame = useRef<number>(0);

  const tick = () => {
    if (start.current === null) return;
    const p = Math.min(1, (performance.now() - start.current) / 600);
    setProgress(p);
    if (p < 1) frame.current = requestAnimationFrame(tick);
  };
  const down = () => {
    if (disabled) return;
    start.current = performance.now();
    frame.current = requestAnimationFrame(tick);
  };
  const up = () => {
    cancelAnimationFrame(frame.current);
    const done = start.current !== null && performance.now() - start.current >= 600;
    start.current = null;
    setProgress(0);
    if (done) onCommit();
  };

  return (
    <button
      className={`${btn} relative w-full select-none overflow-hidden border border-chrome text-text`}
      disabled={disabled}
      onPointerDown={down}
      onPointerUp={up}
      onPointerLeave={() => {
        cancelAnimationFrame(frame.current);
        start.current = null;
        setProgress(0);
      }}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
          e.preventDefault();
          down();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          up();
        }
      }}
      onBlur={() => {
        cancelAnimationFrame(frame.current);
        start.current = null;
        setProgress(0);
      }}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Hold to raid. Hold Enter or Space for under a second, then let go."
    >
      <span className="absolute inset-y-0 left-0 bg-chrome" style={{ width: `${progress * 100}%` }} />
      <span className="relative">{progress >= 1 ? "Release to raid" : "Hold to raid"}</span>
    </button>
  );
}
