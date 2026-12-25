import js from "@eslint/js";
import hooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default [
  { ignores: ["dist", "node_modules", "android"] },
  js.configs.recommended,
  {
    files: ["**/*.{js,jsx}"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", parserOptions: { ecmaFeatures: { jsx: true } }, globals: { ...globals.browser, ...globals.node, __VERSION__: "readonly" } },
    plugins: { "react-hooks": hooks, spendly: { rules: { "jsx-uses": { create: (context) => ({ JSXIdentifier: (node) => context.sourceCode.markVariableAsUsed(node.name, node) }) } } } },
    rules: { "spendly/jsx-uses": "error", "react-hooks/rules-of-hooks": "error", "react-hooks/exhaustive-deps": "error", "no-unused-vars": ["error", { varsIgnorePattern: "^_", argsIgnorePattern: "^_", ignoreRestSiblings: true }] },
  },
  { files: ["dev/worker.js"], languageOptions: { globals: { ...globals.serviceworker, __VERSION__: "readonly", __FILES__: "readonly" } } },
];
