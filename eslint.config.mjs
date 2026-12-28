import tseslint from "typescript-eslint";

export default [
  {
    ignores: [
      "dist/**",
      "test-dist/**",
      "test-results/**",
      "playwright-report/**",
    ],
  },
  ...tseslint.configs.strictTypeChecked.map((config) => ({
    ...config,
    files: ["**/*.ts"],
  })),
  {
    files: ["**/*.ts"],
    languageOptions: {
      parserOptions: {
        project: [
          "./tsconfig.server.json",
          "./tsconfig.app.json",
          "./tsconfig.test.json",
        ],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unsafe-type-assertion": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        {
          "ts-expect-error": true,
          "ts-ignore": true,
          "ts-nocheck": true,
          "ts-check": false,
        },
      ],
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "no-restricted-syntax": [
        "error",
        { selector: "TSImportEqualsDeclaration", message: "Use ESM." },
      ],
      "no-restricted-imports": [
        "error",
        { patterns: ["./app.js", "./app.ts", "./server.js", "./server.ts"] },
      ],
    },
  },
  {
    files: ["src/app.ts", "src/contracts.ts", "tests/host.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        "process",
        "Buffer",
        "global",
        "__dirname",
        "__filename",
        "require",
        "module",
        "exports",
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            "node:*",
            "bun",
            "**/server.js",
            "**/server.ts",
            "**/stdio",
          ],
        },
      ],
    },
  },
];
