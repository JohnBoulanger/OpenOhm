import { builtinModules } from "node:module";
import css from "@eslint/css";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import commentNeedsLink from "./lint/comment-needs-link.js";
import { designColoursInCode, designColoursInStyles } from "./lint/design-colours.js";

const openohm = {
  rules: {
    "comment-needs-link": commentNeedsLink,
    "design-colours-in-code": designColoursInCode,
    "design-colours-in-styles": designColoursInStyles,
  },
};

const node = ["node:*", ...builtinModules.map((name) => `/${name}`)];

const effects = {
  name: "react",
  importNames: ["useEffect", "useLayoutEffect", "useInsertionEffect", "default"],
  message:
    "Work the value out while rendering, or do the work in the event handler. If this really has to follow something outside React, write a named hook in src/renderer/hooks/. Import what you need from React by name.",
};

const outsideTheScreen = {
  group: ["electron", ...node, "**/main/**"],
  message:
    "Screens can't touch files, USB or other programs. Do it in src/main/ and offer it to screens as one named action in src/preload/.",
};

export default defineConfig(
  globalIgnores(["out/", "evidence/", "test-results/", "website/", "docs/"]),
  { linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "error" } },
  {
    files: ["**/*.{js,mjs,ts,tsx}"],
    languageOptions: { parser: tseslint.parser },
    plugins: { openohm },
    rules: { "openohm/comment-needs-link": "error" },
  },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
  },
  {
    files: ["e2e/**/*.ts"],
    rules: { "no-empty-pattern": "off" },
  },
  {
    files: ["src/renderer/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended],
    rules: {
      "openohm/design-colours-in-code": "error",
      "no-restricted-imports": ["error", { paths: [effects], patterns: [outsideTheScreen] }],
    },
  },
  {
    files: ["src/renderer/hooks/**/*.ts"],
    rules: { "no-restricted-imports": ["error", { patterns: [outsideTheScreen] }] },
  },
  {
    files: ["src/gadget/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["electron", "react", "react-dom", "node:*", "**/main/**", "**/renderer/**"],
              message:
                "src/gadget/ only describes and checks gadgets, so every part of the app can use it. Move this to the code that calls it.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.css"],
    language: "css/css",
    plugins: { css, openohm },
    rules: {
      "openohm/comment-needs-link": "error",
      "openohm/design-colours-in-styles": "error",
      "css/no-duplicate-imports": "error",
      "css/no-empty-blocks": "error",
    },
  },
  {
    files: ["src/renderer/ui/tokens.css"],
    rules: { "openohm/design-colours-in-styles": "off" },
  },
);
