import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The brand fonts (Playfair Display, Geist) are read from disk to draw the PDFs: ship them with those routes
  outputFileTracingIncludes: {
    '/api/admin/refunds/**': ['./public/fonts/**/*'],
    '/api/admin/guide/**': ['./public/fonts/**/*']
  },
  // One-off documents shared by link (proposals, partner prices, a client's gift card): reachable,
  // but never in search results
  async headers() {
    const privateFiles = ['proposal.html', 'menu-proposal.html', 'tarifs-airbnb.html', 'business-card.html', 'bon-cadeau-violette.html'];
    return privateFiles.map(file => ({
      source: `/${file}`,
      headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
    }));
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 's3.us-west-2.amazonaws.com',
      },
      {
        protocol: 'https',
        hostname: '*.s3.us-west-2.amazonaws.com',
      },
      {
        protocol: 'https',
        hostname: 'prod-files-secure.s3.us-west-2.amazonaws.com',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      }
    ],
  },
};

export default nextConfig;
