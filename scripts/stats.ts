import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { DATA_DIR, METADATA_DIR, SUPPLY } from "./config";

type Attribute = { trait_type: string; value: string };
type Metadata = { tokenId: number; image: string; attributes: Attribute[] };

// Base power by rarity tier. Aura and accessory add small fixed bonuses.
export const TIER_POWER: Record<string, number> = {
  Common: 100,
  Uncommon: 115,
  Rare: 135,
  Epic: 160,
  Legendary: 190,
};
export const BONUS = {
  aura: 8,
  accessory: 5,
};

// Eight tag colors, one per background family. Order matches the frontend palette.
export const TAG_COLORS = ["#B6FF3B", "#FF3DA5", "#FF7A1A", "#3BE8FF", "#FFE53B", "#9DFF8A", "#FF8AD8", "#7AA8FF"];
const FAMILIES: Record<string, number> = {
  "Fresh Green": 0,
  "Lime Green": 0,
  Radioactive: 0,
  "Light Magenta": 1,
  Magenta: 1,
  Rosie: 1,
  "Coral Pink": 2,
  "Peach Pink": 2,
  Sunlight: 2,
  "Red Sky": 2,
  "Afternoon Orange": 2,
  "Blood Red": 2,
  Aqua: 3,
  "Deep Aqua": 3,
  "Aqua Blue": 3,
  Lemon: 4,
  "Lemon Yellow": 4,
  Gold: 4,
  "Bright Yellow": 4,
  Mint: 5,
  "Aqua Mint": 5,
  "Rosy Pink": 6,
  "Rose Pink": 6,
  "Soft Lavender": 6,
  "Light Purple": 7,
  Mon: 7,
  "Sky Blue": 7,
  "Deep Blue": 7,
  "Deep Purple": 7,
  "Royal Blue": 7,
  "Supreme Purple": 7,
  "Noble Blue": 7,
};

function trait(m: Metadata, type: string) {
  return m.attributes.find((a) => a.trait_type === type)?.value;
}

// The ten 1:1 Legendaries have no Background trait, so their color comes from the token ID.
export function tagColorFor(tokenId: number, background: string | undefined) {
  if (background === undefined) return tokenId % TAG_COLORS.length;
  const color = FAMILIES[background];
  if (color === undefined) throw new Error(`token ${tokenId}: unknown background ${background}`);
  return color;
}

export function powerFor(m: Metadata) {
  const tier = trait(m, "Tier") ?? "Common";
  const base = TIER_POWER[tier];
  if (base === undefined) throw new Error(`token ${m.tokenId}: unknown tier ${tier}`);
  let power = base;
  if (trait(m, "Aura")) power += BONUS.aura;
  if (trait(m, "Accessory")) power += BONUS.accessory;
  return power;
}

function main() {
  const files = readdirSync(METADATA_DIR).filter((f) => f.endsWith(".json"));
  if (files.length !== SUPPLY) throw new Error(`expected ${SUPPLY} metadata files, found ${files.length}. Run pnpm snapshot`);

  const stats = files
    .map((f) => JSON.parse(readFileSync(resolve(METADATA_DIR, f), "utf8")) as Metadata)
    .sort((a, b) => a.tokenId - b.tokenId)
    .map((m) => ({
      tokenId: m.tokenId,
      power: powerFor(m),
      tagColor: tagColorFor(m.tokenId, trait(m, "Background")),
      tier: trait(m, "Tier") ?? "Common",
      image: m.image,
    }));

  writeFileSync(resolve(DATA_DIR, "stats.json"), JSON.stringify(stats, null, 1) + "\n");

  const count = (key: (s: (typeof stats)[number]) => string | number) =>
    stats.reduce<Record<string, number>>((acc, s) => ((acc[key(s)] = (acc[key(s)] ?? 0) + 1), acc), {});
  console.log("tiers", count((s) => s.tier));
  console.log("tag colors", count((s) => s.tagColor));
  const powers = stats.map((s) => s.power);
  console.log(`power min ${Math.min(...powers)} max ${Math.max(...powers)}`);
  console.log(`wrote data/stats.json with ${stats.length} tokens`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
