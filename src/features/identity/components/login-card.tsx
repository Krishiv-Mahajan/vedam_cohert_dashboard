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
  const [errorMsg, setErrorMsg] = useState<string | null>(
    initialError ? "not_registered" : null,
  );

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
        <h1 className="text-3xl leading-[1.14] font-black tracking-tight text-[#111827] sm:text-4xl xl:text-[40px]">
          Vedam School
          <br />
          of Technology
        </h1>

        {/* Subtitle */}
        <p className="mt-3.5 text-sm leading-relaxed font-normal text-gray-500 sm:mt-4">
          Login with your email-id registered with Vedam
        </p>

        {/* Not registered alert if auth is not successful */}
        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <span className="mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full bg-red-500" />
            <div className="leading-relaxed">
              <strong className="font-semibold text-red-900">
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
      </div>
    </div>
  );
}
