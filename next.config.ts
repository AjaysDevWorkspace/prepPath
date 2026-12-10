import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdf.js loads its worker from node_modules at runtime; keep it external and ship the worker file with the API function.
  serverExternalPackages: ['pdfjs-dist'],
  outputFileTracingIncludes: { '/api/portal': ['./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'] },
};

export default nextConfig;
