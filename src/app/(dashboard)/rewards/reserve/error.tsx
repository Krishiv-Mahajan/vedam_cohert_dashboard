"use client";
import { Button } from "@/components/ui/button";
export default function Error({ reset }: { reset: () => void }) {
  return (
    <div className="space-y-4 p-8">
      <p role="alert">
        Reservation details could not be loaded. After an interrupted
        confirmation, keep the same request link and check history before
        creating another request.
      </p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
