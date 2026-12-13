"use client";

import { useState, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CatalogueDrawer({
  name,
  closeHref,
  children,
}: {
  name: string;
  closeHref: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [returnFocusTo] = useState<HTMLElement | null>(() =>
    typeof document !== "undefined" &&
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) router.push(closeHref, { scroll: false });
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const meaningfulOpener =
              returnFocusTo?.isConnected &&
              returnFocusTo !== document.body &&
              returnFocusTo !== document.documentElement &&
              returnFocusTo.getClientRects().length > 0 &&
              returnFocusTo.matches(
                "a[href],button,input,select,textarea,[tabindex]",
              ) &&
              !returnFocusTo.matches(
                ":disabled,[inert],[aria-disabled='true']",
              ) &&
              !returnFocusTo.closest("[inert],[aria-hidden='true']");
            const target = meaningfulOpener
              ? returnFocusTo
              : document.getElementById("catalogue-search");
            target?.focus({ preventScroll: true });
          }}
          className="fixed inset-y-0 right-0 z-50 w-full max-w-2xl overflow-y-auto border-l border-border bg-card p-5 shadow-xl outline-none sm:p-8"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-2xl font-semibold">
                {name}
              </Dialog.Title>
              <Dialog.Description className="mt-2 text-sm text-muted-foreground">
                Review the exact option, confirmed availability and approved
                terms before reserving.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button
                variant="outline"
                className="min-h-11 min-w-11"
                aria-label="Close reward details"
              >
                <X aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
