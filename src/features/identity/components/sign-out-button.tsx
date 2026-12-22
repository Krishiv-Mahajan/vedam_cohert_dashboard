"use client";

import { useActionState } from "react";
import { signOut } from "../actions/sign-out";

interface SignOutButtonProps {
  className?: string;
  variant?: "outline" | "solid" | "ghost";
}

export function SignOutButton({
  className = "",
  variant = "outline",
}: SignOutButtonProps) {
  const [error, action, isLoading] = useActionState(signOut, "");

  const baseStyles =
    "inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold transition-all duration-200 focus:outline-hidden disabled:opacity-50 active:scale-[0.98] cursor-pointer";

  const variantStyles =
    variant === "solid"
      ? "bg-primary text-white hover:bg-[#5c0fb0] shadow-xs"
      : variant === "ghost"
        ? "text-muted-foreground hover:text-foreground hover:bg-gray-100"
        : "border border-border bg-card text-foreground hover:bg-muted hover:border-gray-400 shadow-card";

  return (
    <form action={action}>
      <button
        type="submit"
        disabled={isLoading}
        className={`${baseStyles} ${variantStyles} ${className}`}
      >
        {isLoading ? "Signing out..." : "Sign Out"}
      </button>
      {error && (
        <p className="mt-1 text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
