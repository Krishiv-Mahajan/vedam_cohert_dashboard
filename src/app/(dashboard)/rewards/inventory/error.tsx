"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="space-y-4 p-6">
      <h1 className="text-xl font-bold">Inventory could not be loaded</h1>
      <p>
        Refresh to check the current record before retrying a write. Keep the
        same request URL for unchanged details.
      </p>
      <Button onClick={reset}>Try again</Button>
      <Link className="ml-4 underline" href="/rewards/inventory">
        Inventory history
      </Link>
    </main>
  );
}
