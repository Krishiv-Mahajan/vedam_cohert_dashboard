import React from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { SignOutButton } from "@/features/identity/components/sign-out-button";

export const metadata: Metadata = {
  title: "Access Restricted | Vedam School of Technology",
  description: "Account not authorized for platform access.",
};

export default async function AccessDeniedPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const authorization = user
    ? await getUserAuthorization(supabase, user.id)
    : null;
  const isScopedDenial = authorization?.isAuthorized === true;
  const userEmail = user?.email;

  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-8 shadow-card sm:p-10">
        {/* Vedam Logo */}
        <div className="mb-6 flex items-center">
          <Image
            src="/brand/vedam-logo.png"
            alt="Vedam School of Technology"
            width={160}
            height={48}
            className="h-10 w-auto object-contain"
            priority
          />
        </div>

        {/* Status Eyebrow */}
        <div className="mb-2 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fef3c7] px-3 py-1 text-xs font-semibold tracking-wider text-[#92400e] uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#92400e]" />
            {isScopedDenial ? "Access Restricted" : "Access"}
          </span>
        </div>

        {/* Title */}
        <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {isScopedDenial
            ? "Access to this page is restricted"
            : "Your account is not on the pilot roster yet"}
        </h1>

        {/* Message */}
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          {isScopedDenial ? (
            "Your account does not have permission to open this page."
          ) : userEmail ? (
            <>
              Signed in as{" "}
              <strong className="font-semibold text-foreground">
                {userEmail}
              </strong>
              . Cohort access is granted by an administrator after the
              application is accepted, so there is nothing on your side to fix.
            </>
          ) : (
            <>Your account is not registered with Vedam.</>
          )}
        </p>

        {!isScopedDenial && (
          <div className="mt-5 rounded-xl border border-border bg-muted p-4">
            <p className="text-xs font-semibold text-foreground">
              What happens next
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              An administrator reviews the roster each working day, or you can
              contact your Vedam Admissions Coordinator if you believe this is
              an error.
            </p>
          </div>
        )}

        {/* Actions */}
        {isScopedDenial ? (
          <Link
            href="/welcome"
            className="mt-8 inline-flex h-11 w-full items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors duration-120 hover:bg-[#5c0fb0] active:bg-[#530e99]"
          >
            Return to Dashboard
          </Link>
        ) : (
          <div className="mt-8 flex flex-col gap-3">
            {user && (
              <Link
                href="/apply"
                className="inline-flex h-11 w-full items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors duration-120 hover:bg-[#5c0fb0] active:bg-[#530e99]"
              >
                Continue Application Draft &rarr;
              </Link>
            )}

            {user ? (
              <SignOutButton
                className="h-11 w-full rounded-full"
                variant="outline"
              />
            ) : (
              <Link
                href="/login"
                className="inline-flex h-11 w-full items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors duration-120 hover:bg-[#5c0fb0] active:bg-[#530e99]"
              >
                Return to Sign In
              </Link>
            )}

            <Link
              href="/login"
              className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-border bg-card px-5 text-sm font-medium text-foreground transition-colors duration-120 hover:bg-muted"
            >
              Try Another Account
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
