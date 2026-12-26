"use client";

import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface BlurTextProps {
  text: string;
  className?: string;
  delayStepMs?: number;
  highlightWords?: string[];
  highlightClassName?: string;
}

/**
 * Word-by-word blur-to-focus reveal animation.
 * Respects `prefers-reduced-motion` by rendering immediately without blur transitions.
 */
export function BlurText({
  text,
  className,
  delayStepMs = 45,
  highlightWords = [],
  highlightClassName = "text-primary",
}: BlurTextProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      return;
    }

    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const words = text.split(" ");
  const highlightSet = new Set(highlightWords.map((w) => w.toLowerCase()));

  return (
    <span
      ref={ref}
      className={cn("inline-flex flex-wrap justify-center", className)}
    >
      {words.map((word, index) => {
        const clean = word.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
        const isHighlighted = highlightSet.has(clean);

        return (
          <span
            key={`${word}-${index}`}
            className={cn(
              "inline-block transition-all duration-500 ease-out motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:blur-none motion-reduce:transition-none",
              visible
                ? "blur-0 translate-y-0 opacity-100"
                : "translate-y-2 opacity-0 blur-[6px]",
              isHighlighted && highlightClassName,
              index < words.length - 1 && "mr-[0.26em]",
            )}
            style={{
              transitionDelay: visible ? `${index * delayStepMs}ms` : "0ms",
            }}
          >
            {word}
          </span>
        );
      })}
    </span>
  );
}
