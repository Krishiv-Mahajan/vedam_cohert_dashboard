import React from "react";
import type { Metadata } from "next";
import { LoginHero } from "@/features/identity/components/login-hero";
import { LoginCard } from "@/features/identity/components/login-card";

export const metadata: Metadata = {
  title: "Login | Vedam School of Technology",
  description:
    "Sign in to the Vedam Cohort Dashboard with your registered Google account.",
};

interface LoginPageProps {
  searchParams?: Promise<{ error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const resolvedParams = searchParams ? await searchParams : undefined;
  const error = resolvedParams?.error;

  return (
    <main className="flex min-h-screen w-full flex-col bg-white lg:grid lg:grid-cols-12">
      {/* Left educational showcase panel - only shown on lg screens */}
      <section className="hidden h-full overflow-hidden lg:col-span-7 lg:flex xl:col-span-8">
        <LoginHero />
      </section>

      {/* Right sign-in panel - full width on mobile, right column on desktop */}
      <section className="flex min-h-screen w-full flex-1 items-center justify-center lg:col-span-5 xl:col-span-4">
        <LoginCard initialError={error} />
      </section>
    </main>
  );
}
