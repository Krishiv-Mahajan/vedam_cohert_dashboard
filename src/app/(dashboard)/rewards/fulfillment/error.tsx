"use client";
import { Button } from "@/components/ui/button";
export default function Error({ reset }: { reset: () => void }) {
  return (
    <section className="space-y-4 p-8">
      <p role="alert">
        The reservation could not be loaded. After an interrupted command,
        refresh the recorded outcome before retrying.
      </p>
      <Button onClick={reset}>Refresh record</Button>
    </section>
  );
}
