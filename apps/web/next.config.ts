import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@minecolabs/shared'],
  poweredByHeader: false,
};

export default nextConfig;
