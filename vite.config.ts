import { defineConfig } from "vite-plus";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: {},
  lint: {
    jsPlugins: [
      {
        name: "vite-plus",
        specifier: "vite-plus/oxlint-plugin",
      },
    ],
    categories: { correctness: "error" },
    rules: {
      "no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
      "no-nested-ternary": "warn",
      "vite-plus/prefer-vite-plus-imports": "error",
    },
    options: { typeAware: true, typeCheck: true },
    overrides: [
      {
        files: ["apps/web/lib/database.types.ts"],
        rules: { "typescript/no-redundant-type-constituents": "off" },
      },
      {
        files: ["workflow/vite.config.ts"],
        rules: { "vite-plus/prefer-vite-plus-imports": "off" },
      },
    ],
  },
});
