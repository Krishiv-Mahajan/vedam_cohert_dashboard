import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    optimizePackageImports: [
      "@supabase/supabase-js",
      "@supabase/ssr",
      "radix-ui",
      "zod",
      "@vercel/speed-insights",
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
      },
    },
  },
  async redirects() {
    return [
      {
        source: "/app/mission",
        destination: "/app/missions",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
