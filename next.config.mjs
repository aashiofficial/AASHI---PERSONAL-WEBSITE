/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Static export: `npm run build` writes an upload-ready `out/` folder.
  output: "export",
  images: { unoptimized: true },
};

export default nextConfig;
