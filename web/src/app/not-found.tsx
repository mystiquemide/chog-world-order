import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="" width={56} height={56} />
      <h1 className="font-display text-2xl uppercase">Off the map</h1>
      <p className="text-sm text-muted">This page doesn&apos;t exist. The districts are back on the map.</p>
      <Link href="/" className="inline-flex min-h-11 items-center rounded-full bg-chrome px-5 text-sm font-semibold">Back to the map</Link>
    </main>
  );
}
