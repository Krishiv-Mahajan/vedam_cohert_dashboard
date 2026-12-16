import React from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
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
    <main className="flex min-h-screen w-full flex-col items-center justify-center bg-[#FAF8FF] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-purple-100 bg-white p-8 shadow-sm sm:p-10">
        {/* Vedam Logo */}
        <div className="mb-8 flex justify-center">
          <Image
            src="/brand/vedam-logo.png"
            alt="Vedam School of Technology"
            width={160}
            height={48}
            className="h-10 w-auto object-contain"
            priority
          />
        </div>

        {/* Status Badge */}
        <div className="mb-4 flex justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            {isScopedDenial ? "Access Restricted" : "Not Registered"}
          </span>
        </div>

        {/* Title */}
        <h1 className="text-center text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
          {isScopedDenial
            ? "Access to This Page Is Restricted"
            : "Account Not Registered"}
        </h1>

        {/* Message */}
        <p className="mt-3 text-center text-sm leading-relaxed text-gray-600">
          {isScopedDenial ? (
            "Your account does not have permission to open this page."
          ) : userEmail ? (
            <>
              Your account{" "}
              <strong className="font-semibold text-gray-900">
                {userEmail}
              </strong>{" "}
              is not registered with Vedam.
            </>
          ) : (
            <>Your account is not registered with Vedam.</>
          )}
        </p>

        {!isScopedDenial && (
          <p className="mt-3 text-center text-xs leading-relaxed text-gray-500">
            Please login with your email-id registered with Vedam, or contact
            your Vedam Admissions Coordinator if you believe this is an error.
          </p>
        )}

        {/* Actions */}
        {isScopedDenial ? (
          <Link
            href="/welcome"
            className="mt-8 inline-flex w-full items-center justify-center rounded-xl bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all duration-200 hover:bg-[#6D28D9]"
          >
            Return to Dashboard
          </Link>
        ) : (
          <div className="mt-8 flex flex-col gap-3">
            {user && (
              <Link
                href="/apply"
                className="inline-flex w-full items-center justify-center rounded-xl bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all duration-200 hover:bg-[#6D28D9] active:scale-[0.98]"
              >
                Continue Application Draft &rarr;
              </Link>
            )}

            {user ? (
              <SignOutButton className="w-full" variant="outline" />
            ) : (
              <Link
                href="/login"
                className="inline-flex w-full items-center justify-center rounded-xl bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all duration-200 hover:bg-[#6D28D9] active:scale-[0.98]"
              >
                Return to Sign In
              </Link>
            )}

            <Link
              href="/login"
              className="inline-flex w-full items-center justify-center rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 shadow-2xs transition-all duration-200 hover:border-gray-300 hover:bg-gray-50"
            >
              Try Another Account
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
