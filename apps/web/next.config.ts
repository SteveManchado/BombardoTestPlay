import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Archivos estáticos en out/: los sirve el mismo Worker que lleva las salas (apps/server)
  output: process.env.NODE_ENV === 'production' ? 'export' : undefined,
  transpilePackages: ['@bb/engine'],
  reactStrictMode: true,
};

export default nextConfig;
