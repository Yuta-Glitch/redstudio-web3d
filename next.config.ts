import type { NextConfig } from 'next';

const isGitHubPages = process.env.GITHUB_PAGES === 'true';

const nextConfig: NextConfig = isGitHubPages
  ? {
      output: 'export',
      basePath: '/redstudio-web3d',
      assetPrefix: '/redstudio-web3d',
    }
  : {};

export default nextConfig;
