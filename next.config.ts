import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // 카탈로그가 런타임에 fs로 읽으므로 서버리스 번들에 JSON을 포함시킨다
  outputFileTracingIncludes: { "/rooms/[floorplanId]": ["./content/**/*.json"] },
};

export default nextConfig;
