import eslint from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

/**
 * Naming rules from docs/RULES.md (rules 4 and 5):
 * every identifier must say what it holds or does, including loop indices.
 */
const vagueIdentifiers = [
  "data", "tmp", "temp", "res", "resp", "ret", "val", "obj", "arr", "str", "num",
  "cb", "err", "idx", "foo", "bar", "baz", "stuff", "thing",
];

export default defineConfig(
  { ignores: ["**/node_modules/**", "**/dist/**", "**/coverage/**"] },
  eslint.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ["naming-rules-sample.ts"] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "id-length": ["error", { min: 3, properties: "never", exceptions: ["id", "db", "fs", "os"] }],
      "id-denylist": ["error", ...vagueIdentifiers],
      "@typescript-eslint/naming-convention": [
        "error",
        { selector: "default", format: ["camelCase"], leadingUnderscore: "forbid" },
        { selector: "variable", format: ["camelCase", "UPPER_CASE", "PascalCase"] },
        {
          selector: "variable",
          types: ["boolean"],
          format: ["PascalCase"],
          prefix: ["is", "has", "should", "can", "was", "are", "will", "must"],
        },
        { selector: "typeLike", format: ["PascalCase"] },
        { selector: "enumMember", format: ["PascalCase", "UPPER_CASE"] },
        { selector: "import", format: ["camelCase", "PascalCase"] },
        { selector: ["objectLiteralProperty", "typeProperty"], format: null },
      ],
    },
  },
);
