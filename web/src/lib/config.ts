import type { Address } from "viem";
import { latLngToCell } from "h3-js";

export type Mode = "live" | "practice";

const addr = (v?: string) => (v && /^0x[0-9a-fA-F]{40}$/.test(v) ? (v as Address) : undefined);

export const GAME: Record<Mode, Address | undefined> = {
  live: addr(process.env.NEXT_PUBLIC_GAME_ADDRESS) ?? "0xaA1040521468C81cD63371e23896F03aCDC26308",
  practice: addr(process.env.NEXT_PUBLIC_PRACTICE_ADDRESS) ?? "0xa741528a8bF01aA9Ecc95d1D93704Bb9961F9D91",
};

export const TAG_COLORS = ["#B6FF3B", "#FF3DA5", "#FF7A1A", "#3BE8FF", "#FFE53B", "#9DFF8A", "#FF8AD8", "#7AA8FF"];
export const tagColor = (i: number) => TAG_COLORS[i % TAG_COLORS.length];

export const H3_RES = 6;
export const DECAY = 72 * 3600;
export const REFRESH_COOLDOWN = 3600;
export const CLAIM_COOLDOWN = 60;
export const RAID_COOLDOWN = 600;
export const RAID_DELAY = 2n;
export const RAID_WINDOW = 256n;
export const BONUS_BPS = 12_500;
export const CHOG_PER_STRENGTH = 10n ** 20n;

export const START_CELL = latLngToCell(6.52, 3.38, H3_RES);
export const CHOG_MARKET = "https://opensea.io/collection/chog-genesis";
