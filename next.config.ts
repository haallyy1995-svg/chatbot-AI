import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pastikan tracing file berakar di direktori proyek ini
  outputFileTracingRoot: path.resolve(__dirname),
  // Pastikan paket parser dokumen tidak dibundel ke edge/client dan
  // folder sumber knowledge-base/internal tidak ikut terbawa ke function publik secara tidak sengaja.
  serverExternalPackages: ["pdf-parse", "mammoth", "xlsx", "tesseract.js"],
  outputFileTracingExcludes: {
    "*": [
      "./knowledge-base/internal/**/*",
      "./scripts/**/*"
    ],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
