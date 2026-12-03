"use client";

import React, { useState } from "react";
import { GoogleButton } from "./google-button";
import { createClient } from "@/lib/supabase/client";

interface ApplicantSignInButtonProps {
  redirectTo?: string;
}

export function ApplicantSignInButton({
  redirectTo = "/apply",
}: ApplicantSignInButtonProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSignIn = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const supabase = createClient();
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";

      const callbackUrl = `${origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`;

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl,
        },
      });

      if (error) {
        console.error("[APPLICANT_SIGN_IN_ERROR]", error);
        setLoading(false);
        setErrorMsg("Failed to initiate sign-in. Please try again.");
        return;
      }

      if (data?.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      console.error("[APPLICANT_SIGN_IN_UNEXPECTED]", err);
      setLoading(false);
      setErrorMsg("Failed to initiate sign-in. Please try again.");
    }
  };

  return (
    <div className="w-full">
      {errorMsg && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
          {errorMsg}
        </div>
      )}
      <GoogleButton onClick={handleSignIn} disabled={loading} />
    </div>
  );
}
