import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // ccxt is loaded at runtime only when GP_VENUE=ccxt; keep it out of the bundle.
  serverExternalPackages: ["ccxt"],
};

export default nextConfig;
