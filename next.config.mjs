/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals.push('@actual-app/api');
    }
    return config;
  },
};

export default nextConfig;
