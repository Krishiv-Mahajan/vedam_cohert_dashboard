import { LoadingState } from "@/components/shared";

export default function ReviewsLoading() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <LoadingState message="Loading assigned pod submissions for review..." />
    </main>
  );
}
