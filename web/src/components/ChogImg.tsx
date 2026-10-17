"use client";

import { useState } from "react";
import { chogImage } from "@/lib/chogs";
import { tagColor } from "@/lib/config";

export function ChogImg({ id, color, size = 48 }: { id: number; color?: number; size?: number }) {
  const [broken, setBroken] = useState(false);
  const ring = color === undefined ? "#2B2440" : tagColor(color);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-line font-mono text-[10px] text-muted"
      style={{ width: size, height: size, boxShadow: `0 0 0 2px ${ring}` }}
    >
      {broken ? (
        `#${id}`
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={chogImage(id)} alt={`Chog #${id}`} width={size} height={size} onError={() => setBroken(true)} />
      )}
    </span>
  );
}
