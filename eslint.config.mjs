import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

// 경로를 실제 파일로 해석해 검사하므로 상대 경로 우회도 막는다 (docs/04 부록 A-1)
const zone = (target, from, message) => ({ target, from, message });
const LAYER_MESSAGE = "레이어 경계 위반입니다. docs/03-folder-structure.md B-3을 확인하세요.";
const forbid = (layer, others) =>
  others.map((other) => zone(`./src/${layer}`, `./src/${other}`, LAYER_MESSAGE));

const packages = (names) => ({
  "no-restricted-imports": ["error", {
    patterns: [{ regex: `^(${names})(/|$)`, message: "이 레이어에서 금지된 패키지입니다." }],
  }],
});

const config = [
  { ignores: [".next/**", "coverage/**", "next-env.d.ts", "playwright-report/**", "test-results/**"] },
  ...nextVitals,
  ...nextTypescript,
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "import/no-restricted-paths": ["error", { basePath: import.meta.dirname, zones: [
        ...forbid("domain", ["app", "features", "scene", "server", "ui", "lib"]),
        ...forbid("scene", ["app", "features", "server", "ui"]),
        ...forbid("features", ["app", "server"]),
        ...forbid("server", ["app", "features", "scene", "ui"]),
        ...forbid("ui", ["app", "features", "scene", "server", "domain"]),
        ...forbid("app", ["scene"]),
        ...["app", "domain", "features", "scene", "ui"].map((layer) =>
          zone(`./src/${layer}`, "./content", "content는 server/catalog.ts에서만 읽습니다.")),
      ] }],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-ignore": true, "ts-expect-error": "allow-with-description" }],
      "no-restricted-syntax": ["error",
        { selector: "ExportAllDeclaration", message: "배럴 export를 만들지 않습니다." },
        { selector: "CallExpression[callee.name='useFrame'] NewExpression", message: "useFrame 안에서 객체를 생성하지 마세요." },
        { selector: "CallExpression[callee.name='useFrame'] CallExpression[callee.name=/^set[A-Z]/]", message: "useFrame 안에서 setState를 호출하지 마세요." },
      ],
    },
  },
  {
    files: ["src/domain/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      ...packages("(?!zod$)[a-z@][^/]*"),
      "no-restricted-globals": ["error", "window", "document"],
    },
  },
  { files: ["src/scene/**"], rules: packages("next|zustand") },
  {
    files: ["src/features/**"],
    ignores: ["src/features/*/viewer-canvas.tsx"],
    rules: packages("three|@react-three"),
  },
];

export default config;
