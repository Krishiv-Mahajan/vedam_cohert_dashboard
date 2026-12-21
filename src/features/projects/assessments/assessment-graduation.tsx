"use client";

import { useRouter } from "next/navigation";
import { useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { GraduateMemberDialog } from "@/features/administration/components/graduate-member-dialog";

type Props = Pick<
  ComponentProps<typeof GraduateMemberDialog>,
  "member" | "cohortId" | "cohortCode" | "assessmentTitle" | "isD12Resolved"
>;

export function AssessmentGraduation(props: Props) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        Open graduation signing
      </Button>
      {open && (
        <GraduateMemberDialog
          {...props}
          isOpen
          onClose={() => setOpen(false)}
          onSuccess={() => router.refresh()}
        />
      )}
    </>
  );
}
