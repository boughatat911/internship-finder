import type { NextConfig } from "next";
const config: NextConfig = { serverExternalPackages: ["write-excel-file"], turbopack: { root: import.meta.dirname }, devIndicators: false };
export default config;
