import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { StandardMerkleTree } from "@openzeppelin/merkle-tree";
import { DATA_DIR } from "./config";

type Stat = { tokenId: number; power: number; tagColor: number };

const stats = JSON.parse(readFileSync(resolve(DATA_DIR, "stats.json"), "utf8")) as Stat[];
const tree = StandardMerkleTree.of(
  stats.map((s) => [s.tokenId, s.power, s.tagColor]),
  ["uint16", "uint16", "uint8"],
);

const proofs: Record<number, { power: number; tagColor: number; proof: string[] }> = {};
for (const [i, [tokenId, power, tagColor]] of tree.entries()) {
  proofs[Number(tokenId)] = { power: Number(power), tagColor: Number(tagColor), proof: tree.getProof(i) };
}

writeFileSync(resolve(DATA_DIR, "proofs.json"), JSON.stringify({ root: tree.root, proofs }) + "\n");
console.log(`root ${tree.root}`);
console.log(`wrote data/proofs.json with ${stats.length} proofs`);
