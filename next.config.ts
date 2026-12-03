import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The brand fonts (Playfair Display, Geist) are read from disk to draw the PDFs: ship them with those routes
  outputFileTracingIncludes: {
    '/api/admin/refunds/**': ['./public/fonts/**/*'],
    '/api/admin/guide/**': ['./public/fonts/**/*']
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
