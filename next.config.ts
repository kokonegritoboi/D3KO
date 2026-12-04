import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: "/pedir", destination: "/", permanent: false },
      { source: "/vas", destination: "/karta", permanent: false },
    ];
  },
};

export default nextConfig;
