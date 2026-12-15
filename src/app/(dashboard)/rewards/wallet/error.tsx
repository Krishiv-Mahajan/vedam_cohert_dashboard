"use client";

import { ErrorState } from "@/components/shared/ErrorState";

export default function WalletError({ reset }: { reset: () => void }) {
  return (
    <div className="mx-auto max-w-7xl p-6">
      <ErrorState
        title="Wallet unavailable"
        message="Your wallet could not be loaded. Please try again."
        onRetry={reset}
      />
    </div>
  );
}
