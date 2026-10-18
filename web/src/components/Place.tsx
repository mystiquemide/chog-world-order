"use client";

import { usePlace } from "@/lib/places";

export function Place({ cell }: { cell: string }) {
  return <>{usePlace(cell) ?? "Locating district..."}</>;
}
