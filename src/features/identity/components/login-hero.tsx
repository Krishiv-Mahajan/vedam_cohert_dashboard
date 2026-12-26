import React from "react";
import { GitPullRequest, Layers, ShieldCheck, Users } from "lucide-react";

export function LoginHero() {
  return (
    <div className="relative hidden h-full w-full overflow-hidden bg-[#F6EEFD] p-10 select-none lg:flex lg:flex-col lg:justify-between xl:p-14">
      {/* Subtle decorative curved background arcs */}
      <svg
        className="pointer-events-none absolute -top-24 -left-24 h-[900px] w-[900px] max-w-none opacity-45"
        viewBox="0 0 1000 1000"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle
          cx="280"
          cy="420"
          r="480"
          stroke="url(#arc-gradient)"
          strokeWidth="120"
        />
        <circle
          cx="280"
          cy="420"
          r="680"
          stroke="url(#arc-gradient)"
          strokeWidth="100"
        />
        <defs>
          <linearGradient id="arc-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E9D5FF" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#FAF5FF" stopOpacity="0.25" />
          </linearGradient>
        </defs>
      </svg>

      {/* Top Header Tag */}
      <div className="relative z-10">
        <span className="text-[13px] font-semibold tracking-[0.28em] text-[#7C3AED] uppercase">
          Learn · Build · Ship
        </span>
      </div>

      {/* Central Cohort Overview Showcase */}
      <div className="relative z-10 my-auto flex w-full max-w-[620px] flex-col gap-6">
        <div className="space-y-3">
          <h2 className="font-heading text-3xl font-bold tracking-tight text-gray-900 xl:text-4xl">
            Vedam 180-Day Open Source Cohort
          </h2>
          <p className="max-w-lg text-sm leading-relaxed text-gray-600">
            Track your learning missions, pod mentorship sessions, verified
            GitHub contributions, and cohort rewards in one place.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-3xl border border-purple-100/80 bg-white p-5 shadow-[0_15px_35px_-10px_rgba(138,24,255,0.07)]">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-purple-50 text-[#7C3AED]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-gray-900">
              180-Day Learning Roadmap
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-gray-600">
              Complete track milestones, submit evidence, and build cohort
              projects with mentor feedback.
            </p>
          </div>

          <div className="rounded-3xl border border-purple-100/80 bg-white p-5 shadow-[0_15px_35px_-10px_rgba(138,24,255,0.07)]">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <GitPullRequest className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-gray-900">
              Verified Contributions
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-gray-600">
              Claim curated issues, record merged pull requests, and earn
              independently verified XP and VC.
            </p>
          </div>

          <div className="rounded-3xl border border-purple-100/80 bg-white p-5 shadow-[0_15px_35px_-10px_rgba(138,24,255,0.07)]">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-gray-900">
              Pod Mentorship
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-gray-600">
              Collaborate in assigned pods with mentor check-ins, live sessions,
              and structured support.
            </p>
          </div>

          <div className="rounded-3xl border border-purple-100/80 bg-white p-5 shadow-[0_15px_35px_-10px_rgba(138,24,255,0.07)]">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-gray-900">
              Public Portfolio &amp; Rewards
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-gray-600">
              Redeem VC for cohort benefits and publish consented open-source
              work to your showcase.
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Footer Tag */}
      <div className="relative z-10 text-xs font-medium text-gray-500">
        Vedam School of Technology · Cohort Platform
      </div>
    </div>
  );
}
