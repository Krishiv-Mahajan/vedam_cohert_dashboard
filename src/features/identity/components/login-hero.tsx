import React from "react";
import { Star, ChevronRight, Play, FlaskConical } from "lucide-react";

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
        <span className="text-[13px] font-semibold tracking-[0.28em] text-[#C4B5FD] uppercase">
          Learn · Teach · Manage
        </span>
      </div>

      {/* Central Floating Cards Showcase */}
      <div className="relative z-10 my-auto flex w-full max-w-[620px] flex-col gap-6">
        {/* Top Row Cards */}
        <div className="grid grid-cols-12 items-start gap-5">
          {/* Card 1: Analytics (Col span 7) */}
          <div className="col-span-7 rounded-3xl border border-purple-100/70 bg-white p-5 shadow-[0_15px_35px_-10px_rgba(138,24,255,0.07)] transition-transform duration-300 hover:-translate-y-0.5">
            <h3 className="text-sm font-bold text-gray-900">Analytics</h3>
            <div className="mt-3 flex justify-between border-b border-gray-100 pb-3 text-xs">
              <div>
                <p className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                  Fees
                </p>
                <p className="mt-0.5 text-xs font-semibold text-gray-800">
                  Collected
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                  Statuses
                </p>
                <p className="mt-0.5 text-xs font-semibold text-gray-800">
                  Pending
                </p>
                <p className="text-[10px] font-medium text-gray-500">
                  All Charts
                </p>
              </div>
            </div>

            {/* Laptop & charts illustration */}
            <div className="mt-3.5 flex h-32 w-full items-center justify-center rounded-2xl bg-gradient-to-b from-[#E0EDFB] to-[#C9E0FA] p-3">
              <svg
                viewBox="0 0 200 120"
                className="h-full w-full max-w-[170px]"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                {/* 3D Laptop Base */}
                <path d="M25 96 L175 96 L190 106 L10 106 Z" fill="#93C5FD" />
                <path d="M10 106 L190 106 L185 111 L15 111 Z" fill="#60A5FA" />
                {/* Laptop Screen */}
                <path
                  d="M42 38 L158 38 L168 96 L32 96 Z"
                  fill="#FFFFFF"
                  stroke="#93C5FD"
                  strokeWidth="2"
                />
                <path d="M45 42 L155 42 L164 93 L36 93 Z" fill="#EFF6FF" />
                {/* Screen Graph Bars */}
                <rect
                  x="54"
                  y="70"
                  width="9"
                  height="20"
                  rx="2"
                  fill="#3B82F6"
                />
                <rect
                  x="68"
                  y="60"
                  width="9"
                  height="30"
                  rx="2"
                  fill="#60A5FA"
                />
                <rect
                  x="82"
                  y="52"
                  width="9"
                  height="38"
                  rx="2"
                  fill="#2563EB"
                />
                <rect
                  x="96"
                  y="64"
                  width="9"
                  height="26"
                  rx="2"
                  fill="#93C5FD"
                />
                <rect
                  x="110"
                  y="55"
                  width="9"
                  height="35"
                  rx="2"
                  fill="#3B82F6"
                />
                <rect
                  x="124"
                  y="48"
                  width="9"
                  height="42"
                  rx="2"
                  fill="#1D4ED8"
                />
                {/* Trend line */}
                <path
                  d="M58 68 Q 78 48, 94 62 T 130 45"
                  stroke="#2563EB"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {/* Card 2: Subjects Group (Col span 5) */}
          <div className="col-span-5 rounded-3xl border border-purple-100/70 bg-white p-4 shadow-[0_15px_35px_-10px_rgba(138,24,255,0.07)] transition-transform duration-300 hover:-translate-y-0.5">
            <div className="rounded-2xl border border-purple-100/60 bg-[#F6EEFD] p-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#8A18FF] shadow-xs">
                  <FlaskConical className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-gray-900">Subjects</h4>
                  <p className="text-[10px] font-medium text-gray-500">Group</p>
                </div>
              </div>
              <p className="mt-3.5 text-[11px] leading-relaxed font-normal text-gray-600">
                Advanced calculus, algebra, and mathematical analysis....
              </p>
              <button
                type="button"
                className="mt-4 w-full rounded-xl border border-[#8A18FF] bg-white py-2 text-center text-[11px] font-semibold text-[#8A18FF] transition-colors hover:bg-[#8A18FF]/5"
              >
                Explore this Class!
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Row Cards */}
        <div className="grid grid-cols-12 items-stretch gap-5">
          {/* Card 3: Coding Class (Col span 5) */}
          <div className="col-span-5 flex flex-col justify-between rounded-3xl border border-purple-100/70 bg-white p-4 shadow-[0_15px_35px_-10px_rgba(138,24,255,0.07)] transition-transform duration-300 hover:-translate-y-0.5">
            <div>
              <div className="mb-3 flex items-center gap-2">
                <div className="flex h-5 w-5 items-center justify-center rounded-md bg-[#2B135C] text-white">
                  <Play className="h-2.5 w-2.5 fill-current" />
                </div>
                <span className="text-xs font-bold text-gray-900">
                  Coding Class
                </span>
              </div>

              {/* Classroom blackboard visual */}
              <div className="relative h-28 w-full overflow-hidden rounded-xl bg-[#1E293B]">
                {/* Chalk formulas background */}
                <svg
                  className="absolute inset-0 h-full w-full opacity-35"
                  viewBox="0 0 160 90"
                  fill="none"
                >
                  <text
                    x="10"
                    y="25"
                    fill="white"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    f(x) = ∫ e^x dx
                  </text>
                  <text
                    x="10"
                    y="45"
                    fill="white"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    ∑ n² + λ = 0
                  </text>
                  <text
                    x="10"
                    y="65"
                    fill="white"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    lim x→∞ 1/x = 0
                  </text>
                </svg>
                {/* Instructor sketch graphic */}
                <div className="absolute bottom-0 left-3 flex items-end">
                  <div className="flex h-18 w-14 flex-col items-center rounded-t-full border-t border-l border-slate-500/30 bg-slate-700/80 pt-2">
                    <div className="h-5 w-5 rounded-full bg-amber-100" />
                  </div>
                </div>

                {/* Progress bar scrub overlay */}
                <div className="absolute right-2.5 bottom-2.5 left-2.5 flex items-center gap-1.5">
                  <div className="relative h-1.5 flex-1 rounded-full bg-white/30">
                    <div className="absolute top-0 left-0 h-full w-2/5 rounded-full bg-[#8A18FF]" />
                    <div className="absolute -top-1 left-[38%] h-3.5 w-3.5 rounded-full border-2 border-white bg-[#8A18FF] shadow-xs" />
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-3.5 flex items-center justify-between border-t border-gray-100 pt-2 text-[11px] text-gray-600">
              <span>View class notes</span>
              <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
            </div>
          </div>

          {/* Card 4: Learn Educate Manage (Col span 3) */}
          <div className="col-span-3 flex flex-col justify-between rounded-3xl bg-[#520D96] p-4 text-white shadow-[0_15px_35px_-10px_rgba(82,13,150,0.35)] transition-transform duration-300 hover:-translate-y-0.5">
            <div className="space-y-1">
              <h4 className="text-xl leading-tight font-black tracking-tight">
                Learn
              </h4>
              <h4 className="text-xl leading-tight font-black tracking-tight">
                Educate
              </h4>
              <h4 className="text-xl leading-tight font-black tracking-tight">
                Manage
              </h4>
            </div>

            {/* Isometric desk line art */}
            <div className="mt-4 h-22 w-full opacity-90">
              <svg viewBox="0 0 100 80" className="h-full w-full" fill="none">
                <path
                  d="M10 60 L90 60 L80 75 L0 75 Z"
                  stroke="#C4B5FD"
                  strokeWidth="1.5"
                />
                <rect
                  x="25"
                  y="30"
                  width="35"
                  height="25"
                  rx="2"
                  stroke="#E9D5FF"
                  strokeWidth="1.5"
                />
                <path d="M20 55 L65 55" stroke="#E9D5FF" strokeWidth="1.5" />
                <circle
                  cx="78"
                  cy="45"
                  r="8"
                  stroke="#A78BFA"
                  strokeWidth="1.2"
                />
                <path
                  d="M78 40 L78 50 M73 45 L83 45"
                  stroke="#A78BFA"
                  strokeWidth="1"
                />
              </svg>
            </div>
          </div>

          {/* Card 5: Solve Questions (Col span 4) */}
          <div className="col-span-4 flex flex-col justify-between rounded-3xl border border-purple-100/70 bg-white p-4 shadow-[0_15px_35px_-10px_rgba(138,24,255,0.07)] transition-transform duration-300 hover:-translate-y-0.5">
            <div>
              <div className="mb-2.5 flex items-center gap-2">
                <div className="flex h-5 w-5 items-center justify-center rounded-md bg-[#2B135C] text-white">
                  <Play className="h-2.5 w-2.5 fill-current" />
                </div>
                <span className="text-xs font-bold text-gray-900">
                  Solve Questions
                </span>
              </div>

              <p className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                Questions
              </p>
              <p className="mt-1 text-[11px] leading-snug font-medium text-gray-800">
                What is the difference between compiled vs interpreted
                languages?
              </p>
            </div>

            <div className="mt-3.5 border-t border-gray-100 pt-2.5">
              <div className="flex items-center gap-1 text-amber-400">
                <Star className="h-3.5 w-3.5 fill-current" />
                <Star className="h-3.5 w-3.5 fill-current" />
                <Star className="h-3.5 w-3.5 fill-current" />
                <Star className="h-3.5 w-3.5 fill-current" />
                <Star className="h-3.5 w-3.5 text-gray-200" />
              </div>
              <div className="mt-1.5 flex justify-between text-[9px] text-gray-500">
                <span>Not satisfied</span>
                <span className="font-semibold text-gray-700">Great</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom spacer */}
      <div className="relative z-10 text-[11px] text-purple-300">
        &copy; Vedam Education Foundation
      </div>
    </div>
  );
}
