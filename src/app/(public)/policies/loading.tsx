import { LoadingState } from "@/components/shared";

export default function PoliciesLoading() {
  return (
    <LoadingState
      message="Loading policies & governance..."
      className="min-h-[50vh]"
    />
  );
}
