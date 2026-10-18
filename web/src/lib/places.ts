"use client";

import { useQuery } from "@tanstack/react-query";
import { cellToLatLng } from "h3-js";

type Geo = { city?: string; locality?: string; principalSubdivision?: string; countryName?: string; countryCode?: string };

const KEY = "cwo-places";
const cache = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
};

let queue = Promise.resolve();

async function lookup(cell: string) {
  const saved = cache()[cell];
  if (saved) return saved;
  const [lat, lng] = cellToLatLng(cell);
  const run = queue.then(async () => {
    const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`);
    const g = (await res.json()) as Geo;
    const town = g.city || g.locality || g.principalSubdivision;
    const country = g.countryCode === "GB" ? "UK" : g.countryCode === "US" ? "USA" : g.countryName;
    return [town, country].filter(Boolean).join(", ") || coords(lat, lng);
  });
  queue = run.then(() => undefined, () => undefined);
  const name = await run;
  localStorage.setItem(KEY, JSON.stringify({ ...cache(), [cell]: name }));
  return name;
}

function coords(lat: number, lng: number) {
  return `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"} ${Math.abs(lng).toFixed(2)}°${lng >= 0 ? "E" : "W"}`;
}

export function usePlace(cell?: string) {
  return useQuery({
    queryKey: ["place", cell],
    enabled: !!cell,
    staleTime: Infinity,
    retry: 1,
    queryFn: () => lookup(cell!),
  }).data;
}
