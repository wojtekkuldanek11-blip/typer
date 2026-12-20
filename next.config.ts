import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { remotePatterns: [{ protocol: "https", hostname: "a.espncdn.com" }] },
  poweredByHeader: false,
};

export default nextConfig;
