import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { DATA_DIR, METADATA_DIR, SUPPLY } from "./config";

type Attribute = { trait_type: string; value: string };
type Metadata = { tokenId: number; image: string; attributes: Attribute[] };

// Base power by rarity tier. Other traits add small fixed bonuses.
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
  specialBase: 10,
};

// Eight tag colors, one per background family. Order matches the frontend palette.
export const TAG_COLORS = ["#B6FF3B", "#FF3DA5", "#FF7A1A", "#3BE8FF", "#FFE53B", "#9DFF8A", "#FF8AD8", "#7AA8FF"];
const FAMILIES: [number, RegExp][] = [
  [1, /magenta|rosie|rose|coral|hot pink|fuchsia/i],
  [6, /pink|peach|blush/i],
  [2, /orange|sunset|tangerine|red|fire|amber/i],
  [4, /lemon|sun|yellow|gold|cream|sand/i],
  [3, /aqua|teal|cyan|turquoise/i],
  [5, /mint|green|lime|olive/i],
  [7, /blue|sky|navy|purple|violet|lavender|mon|night|grey|gray|black|white/i],
];

function trait(m: Metadata, type: string) {
  return m.attributes.find((a) => a.trait_type === type)?.value;
}

export function tagColorFor(background: string | undefined) {
  if (!background) return 0;
  for (const [color, re] of FAMILIES) if (re.test(background)) return color;
  return 0;
}

export function powerFor(m: Metadata) {
  const tier = trait(m, "Tier") ?? "Common";
  const base = TIER_POWER[tier];
  if (base === undefined) throw new Error(`token ${m.tokenId}: unknown tier ${tier}`);
  let power = base;
  if (trait(m, "Aura")) power += BONUS.aura;
  if (trait(m, "Accessory")) power += BONUS.accessory;
  const b = trait(m, "Base");
  if (b && b !== "Origin") power += BONUS.specialBase;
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
      tagColor: tagColorFor(trait(m, "Background")),
      tier: trait(m, "Tier") ?? "Common",
      image: m.image,
    }));

  writeFileSync(resolve(DATA_DIR, "stats.json"), JSON.stringify(stats, null, 1) + "\n");

  const count = <K extends string | number>(key: (s: (typeof stats)[number]) => K) =>
    stats.reduce<Record<string, number>>((acc, s) => ((acc[key(s)] = (acc[key(s)] ?? 0) + 1), acc), {});
  console.log("tiers", count((s) => s.tier));
  console.log("tag colors", count((s) => s.tagColor));
  const powers = stats.map((s) => s.power);
  console.log(`power min ${Math.min(...powers)} max ${Math.max(...powers)}`);
  console.log(`wrote data/stats.json with ${stats.length} tokens`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
