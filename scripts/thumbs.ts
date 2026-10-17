import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { METADATA_DIR, SUPPLY } from "./config";

const source = process.env.IMAGE_DIR;
if (!source) throw new Error("Set IMAGE_DIR to a local copy of the Chog image folder");
const out = resolve(import.meta.dirname, "../web/public/chogs");
mkdirSync(out, { recursive: true });

let missing = 0;
for (let id = 1; id <= SUPPLY; id++) {
  const { image } = JSON.parse(readFileSync(resolve(METADATA_DIR, `${id}.json`), "utf8"));
  const file = resolve(source, image.split("/").pop());
  if (!existsSync(file)) {
    missing++;
    continue;
  }
  await sharp(file).resize(128, 128).webp({ quality: 80 }).toFile(resolve(out, `${id}.webp`));
}
console.log(`wrote ${SUPPLY - missing} thumbnails to ${out}, ${missing} missing`);
