import { LoadingState } from "@/components/shared";

export default function ProgrammeLoading() {
  return (
    <LoadingState
      message="Loading programme syllabus..."
      className="min-h-[50vh]"
    />
  );
}
