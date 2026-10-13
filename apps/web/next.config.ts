import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Served from https://teamorion.tech/app/ behind Nginx.
  basePath: '/app',
  // Self-contained server bundle, so deployment does not need node_modules.
  // NEXT_STANDALONE=false skips it for local `next start` on Windows, where
  // the bundle's symlinks need Developer Mode.
  output: process.env.NEXT_STANDALONE === 'false' ? undefined : 'standalone',
};

export default nextConfig;
