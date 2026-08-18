import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Served from https://teamorion.tech/app/ behind Nginx.
  basePath: '/app',
  // Self-contained server bundle, so deployment does not need node_modules.
  output: 'standalone',
};

export default nextConfig;
