/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',

  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        '@remotion/renderer': false,
        '@remotion/bundler': false,
        '@rspack/core': false,
        '@rspack/binding': false,
        'execa': false,
      };
    }

    config.watchOptions = {
      ...config.watchOptions,
      ignored: [
        '**/node_modules',
        'C:\\pagefile.sys',
        'C:\\hiberfil.sys',
        'C:\\swapfile.sys',
        'C:\\DumpStack.log.tmp',
        'C:\\System Volume Information',
      ],
    };
    return config;
  },
};

// Bundle analyzer — set ANALYZE=true to visualize bundle composition
const finalConfig = process.env.ANALYZE === 'true'
  ? require('@next/bundle-analyzer')({ enabled: true })(nextConfig)
  : nextConfig;

export default finalConfig;
