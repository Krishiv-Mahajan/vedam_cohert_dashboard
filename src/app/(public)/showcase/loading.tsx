import { LoadingState } from "@/components/shared";

export default function ShowcaseLoading() {
  return (
    <LoadingState
      message="Loading cohort showcase..."
      className="min-h-[50vh]"
    />
  );
}
