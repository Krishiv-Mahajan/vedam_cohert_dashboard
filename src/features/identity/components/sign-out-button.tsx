"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

interface SignOutButtonProps {
  className?: string;
  variant?: "outline" | "solid" | "ghost";
}

export function SignOutButton({
  className = "",
  variant = "outline",
}: SignOutButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleSignOut = async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } catch {
      setIsLoading(false);
    }
  };

  const baseStyles =
    "inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold transition-all duration-200 focus:outline-hidden disabled:opacity-50 active:scale-[0.98] cursor-pointer";

  const variantStyles =
    variant === "solid"
      ? "bg-[#7C3AED] text-white hover:bg-[#6D28D9] shadow-xs"
      : variant === "ghost"
        ? "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
        : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400 shadow-2xs";

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={isLoading}
      className={`${baseStyles} ${variantStyles} ${className}`}
    >
      {isLoading ? "Signing out..." : "Sign Out"}
    </button>
  );
}
