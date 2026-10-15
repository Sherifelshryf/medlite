import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The app lives under /app, so the root of the domain is free.
  basePath: '/app',
  // Self-contained server bundle, so a self-hosted deployment does not need
  // node_modules. Vercel builds its own output, and NEXT_STANDALONE=false
  // skips it for local `next start` on Windows, where the bundle's symlinks
  // need Developer Mode.
  output:
    process.env.VERCEL || process.env.NEXT_STANDALONE === 'false' ? undefined : 'standalone',
  experimental: {
    // Insurance cards arrive through server actions, whose 1 MB default turns
    // away an ordinary phone photo. Vercel caps a request at 4.5 MB, and the
    // API accepts files up to 4 MB.
    serverActions: { bodySizeLimit: '4.5mb' },
  },
  async redirects() {
    // Visitors to the bare domain land on the app rather than a 404.
    return [{ source: '/', destination: '/app', basePath: false, permanent: false }];
  },
};

export default nextConfig;
