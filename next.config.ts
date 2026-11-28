import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Enables forbidden(): non-admins opening /admin get a real 403 and no admin data.
    authInterrupts: true,
  },
  async redirects() {
    // Beevo has no refunds; the former refund policy is now the cancellation policy.
    return [{ source: "/refund-policy", destination: "/cancellation-policy", permanent: true }];
  },
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [75, 85],
    deviceSizes: [400, 480, 560, 640, 768, 960, 1080, 1280, 1536],
    imageSizes: [64, 96, 128, 160, 240, 320],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
