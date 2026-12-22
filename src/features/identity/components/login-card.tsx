"use client";

import React, { useState } from "react";
import Image from "next/image";
import { GoogleButton } from "./google-button";
import { createClient } from "@/lib/supabase/client";

interface LoginCardProps {
  onGoogleSignIn?: () => void;
  isLoading?: boolean;
  initialError?: string;
}

export function LoginCard({
  onGoogleSignIn,
  isLoading,
  initialError,
}: LoginCardProps) {
  const [internalLoading, setInternalLoading] = useState(false);
  const [qaEmail, setQaEmail] = useState("");
  const [qaPassword, setQaPassword] = useState("");
  const [qaError, setQaError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    initialError ? "not_registered" : null,
  );

  const handleQaPasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setInternalLoading(true);
      setQaError(null);
      setErrorMsg(null);
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: qaEmail.trim(),
        password: qaPassword,
      });
      if (error) {
        setQaError(error.message);
        setInternalLoading(false);
        return;
      }
      const searchParams = new URLSearchParams(window.location.search);
      const target =
        searchParams.get("returnTo") || searchParams.get("next") || "/welcome";
      window.location.href = target;
    } catch (err) {
      setQaError(err instanceof Error ? err.message : "Sign-in failed");
      setInternalLoading(false);
    }
  };

  const handleSignIn = async () => {
    if (onGoogleSignIn) {
      onGoogleSignIn();
      return;
    }

    try {
      setInternalLoading(true);
      setErrorMsg(null);
      const supabase = createClient();
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";

      let callbackUrl = `${origin}/auth/callback`;
      if (typeof window !== "undefined") {
        const searchParams = new URLSearchParams(window.location.search);
        const target = searchParams.get("returnTo") || searchParams.get("next");
        if (target) {
          callbackUrl = `${origin}/auth/callback?next=${encodeURIComponent(target)}`;
        }
      }

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl,
        },
      });

      if (error) {
        console.error("[LOGIN_SIGN_IN_ERROR]", error);
        setInternalLoading(false);
        setErrorMsg("not_registered");
        return;
      }

      if (data?.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      console.error("[LOGIN_UNEXPECTED_ERROR]", err);
      setInternalLoading(false);
      setErrorMsg("not_registered");
    }
  };

  const loading = isLoading ?? internalLoading;

  return (
    <div className="flex w-full flex-col items-center justify-center px-4 py-12 sm:px-8 lg:px-12 xl:px-16">
      <div className="w-full max-w-[300px] sm:max-w-[360px]">
        {/* Vedam Official Logo */}
        <div className="mb-8 sm:mb-10">
          <Image
            src="/brand/vedam-logo.png"
            alt="Vedam School of Technology"
            width={180}
            height={54}
            className="h-10 w-auto object-contain sm:h-12"
            priority
          />
        </div>

        {/* Title */}
        <h1 className="font-heading text-3xl leading-[1.15] font-bold tracking-tight text-foreground sm:text-4xl">
          Sign in to your cohort
        </h1>

        {/* Subtitle */}
        <p className="mt-3 text-sm leading-relaxed font-normal text-muted-foreground sm:mt-4">
          Use the Google account registered with Vedam. Access is limited to the
          cohort roster.
        </p>

        {/* Not registered alert if auth is not successful */}
        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#fdece8] bg-[#fdece8] p-3.5 text-xs text-[#991b1b]">
            <span className="mt-1 inline-block h-2 w-2 shrink-0 rounded-full bg-[#991b1b]" />
            <div className="leading-relaxed">
              <strong className="font-semibold text-[#991b1b]">
                Not registered.
              </strong>{" "}
              Please login with your email-id registered with Vedam.
            </div>
          </div>
        )}

        {/* Action Button */}
        <div className="mt-8 w-full sm:mt-10">
          <GoogleButton onClick={handleSignIn} disabled={loading} />
        </div>

        {/* Temporary local-only QA email/password login */}
        {process.env.NODE_ENV === "development" && (
          <form
            onSubmit={handleQaPasswordSignIn}
            className="mt-6 space-y-3 rounded-2xl border border-dashed border-border bg-muted p-4"
          >
            <p className="text-xs font-semibold text-foreground">
              Local QA Sign-In (Dev Only)
            </p>
            {qaError && <p className="text-xs text-[#991b1b]">{qaError}</p>}
            <input
              type="email"
              required
              value={qaEmail}
              onChange={(e) => setQaEmail(e.target.value)}
              placeholder="QA email (e.g. admin.qa@vedam.test)"
              className="h-11 w-full rounded-xl border border-border bg-card px-3.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#8a18ff] focus:ring-1 focus:ring-[#8a18ff] focus:outline-none"
            />
            <input
              type="password"
              required
              value={qaPassword}
              onChange={(e) => setQaPassword(e.target.value)}
              placeholder="Password"
              className="h-11 w-full rounded-xl border border-border bg-card px-3.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#8a18ff] focus:ring-1 focus:ring-[#8a18ff] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="h-11 w-full cursor-pointer rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors duration-120 hover:bg-[#5c0fb0] active:bg-[#530e99] disabled:opacity-50"
            >
              {loading ? "Signing in..." : "Sign in with Email (QA)"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
