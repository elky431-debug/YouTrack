import { remotePatterns } from './config/image-hosts.mjs';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // Photos produits, miniatures YouTube et avatars : domaines précis (config/image-hosts.mjs + IMAGE_HOSTS), images
    // redimensionnées et servies par le site (pas de lien direct vers Amazon ou Google depuis le navigateur).
    remotePatterns: remotePatterns(),
    minimumCacheTTL: 60 * 60 * 24 * 7,
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
