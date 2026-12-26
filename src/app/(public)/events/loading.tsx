import { LoadingState } from "@/components/shared";

export default function EventsLoading() {
  return (
    <LoadingState message="Loading public events..." className="min-h-[50vh]" />
  );
}
