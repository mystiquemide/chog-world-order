import type { Metadata } from "next";
import { Suspense } from "react";
import { Game } from "@/components/Game";

export const metadata: Metadata = { title: "Practice map | Chog World Order" };

export default function Practice() {
  return (
    <Suspense>
      <Game mode="practice" />
    </Suspense>
  );
}
