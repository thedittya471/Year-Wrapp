import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";

export default [
  { ignores: ["**/node_modules/**", "**/.next/**", "**/out/**", "**/coverage/**", "**/test-results/**", "**/playwright-report/**"] },
  js.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    files: ["apps/web/**/*.{js,jsx}"],
    ...react.configs.flat.recommended,
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: "detect" } },
  },
  { files: ["apps/web/**/*.{js,jsx}"], ...react.configs.flat["jsx-runtime"] },
  { files: ["apps/web/**/*.{js,jsx}"], rules: { "react/prop-types": "off" } }, // plain JS app: no PropTypes
];
