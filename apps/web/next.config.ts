import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@bb/engine'],
  reactStrictMode: true,
};

export default nextConfig;
