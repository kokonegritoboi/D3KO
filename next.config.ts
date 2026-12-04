import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  async redirects() {
    return [
      { source: '/pedir', destination: '/', permanent: false },
      { source: '/vas', destination: '/karta', permanent: false },
    ];
  },
};

export default nextConfig;
