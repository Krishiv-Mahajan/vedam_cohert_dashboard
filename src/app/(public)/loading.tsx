import { LoadingState } from "@/components/shared";

export default function Loading() {
  return (
    <LoadingState
      message="Loading programme overview..."
      className="min-h-[50vh]"
    />
  );
}
