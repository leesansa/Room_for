import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // 카탈로그가 런타임에 fs로 읽으므로 서버리스 번들에 JSON을 포함시킨다
  outputFileTracingIncludes: { "/rooms/**": ["./content/**/*.json"], "/custom/**": ["./content/**/*.json"], "/homes/**": ["./content/**/*.json"] },
  // 파일 이름에 내용 해시가 있어 바뀌면 주소도 바뀐다
  headers: async () => [{
    source: "/models/:file*",
    headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
  }],
};

export default nextConfig;
