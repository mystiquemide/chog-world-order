import { Suspense } from "react";
import { ChogProfile } from "@/components/ChogProfile";

export default async function ChogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <ChogProfile id={Number(id)} />
    </Suspense>
  );
}
