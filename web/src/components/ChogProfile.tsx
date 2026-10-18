"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useStats } from "@/lib/chogs";
import { tagColor } from "@/lib/config";
import { duration, liveStrength, nowSec, pts, standings, useGameState } from "@/lib/game";
import { ChogImg } from "./ChogImg";
import { Place } from "./Place";

export function ChogProfile({ id }: { id: number }) {
  const mode = useSearchParams().get("mode") === "practice" ? "practice" : "live";
  const state = useGameState(mode);
  const stats = useStats();
  const now = nowSec();
  const s = state.data;
  const stat = stats.data?.get(id);
  const player = s?.players.get(id);
  const row = s ? standings(s, now).find((r) => r.tokenId === id) : undefined;
  const held = s ? s.districts.filter((d) => d.tokenId === id && liveStrength(d, s.players, now) > 0) : [];
  const back = mode === "practice" ? "/practice" : "/";
  const valid = Number.isInteger(id) && id >= 1 && id <= 1969;

  return (
    <main className="mx-auto max-w-lg space-y-6 p-6">
      <Link href={back} className="-my-3 inline-flex min-h-11 items-center text-sm text-chrome">Back to map</Link>
      {!valid ? (
        <p className="text-sm text-muted">There&apos;s no Chog #{id}.</p>
      ) : (
        <>
          <div className="flex items-center gap-4">
            <ChogImg id={id} color={stat?.tagColor} size={96} />
            <div>
              <h1 className="font-display text-2xl uppercase">Chog #{id}</h1>
              <p className="text-sm text-muted">{stat?.tier ?? "..."}</p>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-3 font-mono">
            <Stat label="Power" value={stat?.power ?? "..."} />
            <Stat label="Districts" value={held.length} />
            <Stat label="Points" value={pts(row?.seconds ?? 0)} />
          </dl>
          {stat && (
            <p className="flex items-center gap-2 text-sm text-muted">
              Tag <span className="inline-block h-3 w-8 rounded-full" style={{ background: tagColor(stat.tagColor) }} />
              {player && player.bonusUntil > now && <span>. check-in bonus for {duration(player.bonusUntil - now)}</span>}
            </p>
          )}
          {!player && <p className="text-sm text-muted">This Chog hasn&apos;t entered the {mode === "practice" ? "practice " : ""}map yet.</p>}
          {held.length > 0 && (
            <ul className="space-y-2">
              {held.map((d) => (
                <li key={d.cell}>
                  <Link href={`${back}?cell=${d.cell}`} className="flex items-center justify-between gap-3 rounded-lg border border-line p-3 hover:border-chrome">
                    <span>
                      <span className="block text-sm"><Place cell={d.cell} /></span>
                      <span className="block font-mono text-[11px] text-muted">district {d.cell}</span>
                    </span>
                    <span className="text-right font-mono text-xs text-muted">strength {liveStrength(d, s!.players, now)}<br />held {duration(now - d.heldSince)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-3">
      <dt className="text-[11px] uppercase text-muted">{label}</dt>
      <dd className="text-xl">{value}</dd>
    </div>
  );
}
