import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";
import eslintComments from "@eslint-community/eslint-plugin-eslint-comments";
import reactHooks from "eslint-plugin-react-hooks";
import noUselessEffect from "eslint-plugin-react-you-might-not-need-an-effect";

const __dirname = dirname(fileURLToPath(import.meta.url));

const compat = new FlatCompat({ baseDirectory: __dirname });

// eslint-config-next 15 registers its own eslint-plugin-react-hooks 5.x. Swap in
// the 7.x copy, which has the React Compiler rules, so every config uses one plugin.
const nextConfigs = compat.extends("next/core-web-vitals", "next/typescript").map((config) =>
  config.plugins?.["react-hooks"]
    ? { ...config, plugins: { ...config.plugins, "react-hooks": reactHooks } }
    : config,
);

// Timers in components hide a missing state model. One list, so the map block below
// can repeat it: in flat config a later no-restricted-syntax replaces an earlier one.
const timerMessage =
  "Do not schedule work with a timer. Derive the value during render, act in an event handler, or use a query hook (refetchInterval for polling). See https://react.dev/learn/you-might-not-need-an-effect";
const timerSelectors = ["setTimeout", "setInterval", "requestAnimationFrame"].flatMap((name) => [
  { selector: `CallExpression[callee.name='${name}']`, message: timerMessage },
  { selector: `CallExpression[callee.property.name='${name}']`, message: timerMessage },
]);

// Rules that make React misuse and lint suppressions an error. The existing
// violations are frozen in eslint-suppressions.json; see AGENTS.md.
const ratchetRules = {
  ...reactHooks.configs.flat.recommended.rules,
  ...Object.fromEntries(
    Object.keys(noUselessEffect.configs.recommended.rules).map((rule) => [rule, "error"]),
  ),
  "@eslint-community/eslint-comments/no-use": "error",
  "@typescript-eslint/ban-ts-comment": [
    "error",
    { "ts-ignore": true, "ts-expect-error": true, "ts-nocheck": true, "ts-check": false },
  ],
  "no-restricted-syntax": ["error", ...timerSelectors],
};

// Hydration race (React #418). The app shell starts teams.myTeams,
// teams.myOrganisations and featureFlags.getAll in the browser, so the server
// renders their results as "loading". If a result lands before a page's
// Suspense boundary hydrates, a component that branches on it hydrates with
// markup the server never sent, and React throws #418. A component that reads
// one of these sources must call useHydrated() and render the server view
// until it is true. Feature flags are safe through useFeatureFlags and
// useFeatureEnabled, which do this for you.
// This is its own rule, not more no-restricted-syntax selectors: suppressions are
// counted per rule, so a removed timer would make room for a new ungated read.
const ungated = ":function:not(:has(CallExpression[callee.name='useHydrated']))";
const ungatedShellStateSelectors = [
  `${ungated} CallExpression[callee.name=/^(useTeam|useOptionalTeam|useActiveTeam|useWorkingCountry|useTeamCountry|useScopedCountryOptions)$/]`,
  `${ungated} CallExpression[callee.property.name=/^use(Suspense)?Query$/][callee.object.property.name=/^(myTeams|myOrganisations)$/]`,
];
const rawFlagsSelector =
  "CallExpression[callee.object.property.name='getAll'][callee.object.object.property.name='featureFlags']";
const noUngatedShellState = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      ungated:
        "This reads state the app shell fetches in the browser. Call useHydrated() from ~/hooks/use-hydrated in this component and render the loading view until it is true, or React can throw #418 (see eslint.config.mjs).",
      rawFlags:
        "Use useFeatureFlags or useFeatureEnabled from ~/components/feature-flags-provider. They hold the defaults until hydration ends, so React cannot throw #418.",
    },
  },
  create: (context) => ({
    [ungatedShellStateSelectors.join(", ")]: (node) =>
      context.report({ node, messageId: "ungated" }),
    [rawFlagsSelector]: (node) => context.report({ node, messageId: "rawFlags" }),
  }),
};

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      // Agent worktrees nest full checkouts under .claude/worktrees.
      ".claude/**",
      "playwright-report/**",
      "test-results/**",
      "public/**",
      "next-env.d.ts",
      // Run inside clear-api's image against its Prisma client, not this app.
      "e2e/support/*-seed.ts",
      // Standalone spike CLI (`npm run logie:spike`), not part of the app build.
      "scripts/logie/**",
    ],
  },
  ...nextConfigs,
  {
    rules: {
      // `_`-prefixed names and rest-sibling omits (`const { a: _, ...rest }`) are
      // deliberate discards, not dead code.
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  {
    files: ["src/**"],
    plugins: {
      "@eslint-community/eslint-comments": eslintComments,
      "react-you-might-not-need-an-effect": noUselessEffect,
    },
    rules: ratchetRules,
  },
  {
    files: ["src/**/*.ts", "src/**/*.tsx"],
    // The providers and hooks that define this state, and tests.
    ignores: [
      "src/providers/team-provider.tsx",
      "src/providers/working-country-provider.tsx",
      "src/hooks/use-active-team.ts",
      "src/hooks/use-team-country.ts",
      "src/components/feature-flags-provider.tsx",
      "src/components/onboarding-guard.tsx",
      "**/*.test.ts",
      "**/*.test.tsx",
    ],
    plugins: { clear: { rules: { "no-ungated-shell-state": noUngatedShellState } } },
    rules: { "clear/no-ungated-shell-state": "error" },
  },
  {
    // A paint value that reads feature-state must keep reading it, or Mapbox
    // can crash its render loop (GlitchTip prod #912). `setPaintPropertySafe`
    // checks that; a direct call skips the check.
    files: ["src/components/map/**", "src/lib/map/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='setPaintProperty']",
          message: "Use setPaintPropertySafe from ~/lib/map/safe-paint, which checks the feature-state rule.",
        },
        ...timerSelectors,
      ],
    },
  },
  {
    files: ["src/containers/map/**"],
    rules: {
      "import/no-restricted-paths": [
        "error",
        {
          zones: [
            {
              target: "./src/containers/map",
              from: ["./src/components/map", "./src/lib/map", "./src/app/(app)/map"],
              message: "Map v2 is built in isolation from the old map.",
            },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
