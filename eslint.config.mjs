import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const __dirname = dirname(fileURLToPath(import.meta.url));

const compat = new FlatCompat({ baseDirectory: __dirname });

// Hydration race (React #418). The app shell starts teams.myTeams,
// teams.myOrganisations and featureFlags.getAll in the browser, so the server
// renders their results as "loading". If a result lands before a page's
// Suspense boundary hydrates, a component that branches on it hydrates with
// markup the server never sent, and React throws #418. A component that reads
// one of these sources must call useHydrated() and render the server view
// until it is true. Feature flags are safe through useFeatureFlags and
// useFeatureEnabled, which do this for you.
const NO_HYDRATION_GATE = ":function:not(:has(CallExpression[callee.name='useHydrated']))";
const HYDRATION_GATE_MESSAGE =
  "This reads state the app shell fetches in the browser. Call useHydrated() from ~/hooks/use-hydrated in this component and render the loading view until it is true, or React can throw #418 (see eslint.config.mjs).";
const hydrationRaceRules = [
  {
    selector: `${NO_HYDRATION_GATE} CallExpression[callee.name=/^(useTeam|useOptionalTeam|useActiveTeam|useWorkingCountry|useTeamCountry|useScopedCountryOptions)$/]`,
    message: HYDRATION_GATE_MESSAGE,
  },
  {
    selector: `${NO_HYDRATION_GATE} CallExpression[callee.property.name=/^use(Suspense)?Query$/][callee.object.property.name=/^(myTeams|myOrganisations)$/]`,
    message: HYDRATION_GATE_MESSAGE,
  },
  {
    selector: "CallExpression[callee.object.property.name='getAll'][callee.object.object.property.name='featureFlags']",
    message: "Use useFeatureFlags or useFeatureEnabled from ~/components/feature-flags-provider. They hold the defaults until hydration ends, so React cannot throw #418.",
  },
];
// The providers and hooks that define these sources, and tests.
const hydrationRaceExempt = [
  "src/providers/team-provider.tsx",
  "src/providers/working-country-provider.tsx",
  "src/hooks/use-active-team.ts",
  "src/hooks/use-team-country.ts",
  "src/components/feature-flags-provider.tsx",
  "src/components/onboarding-guard.tsx",
  "**/*.test.ts",
  "**/*.test.tsx",
];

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
  ...compat.extends("next/core-web-vitals", "next/typescript"),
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
    files: ["src/**/*.ts", "src/**/*.tsx"],
    ignores: hydrationRaceExempt,
    rules: {
      "no-restricted-syntax": ["error", ...hydrationRaceRules],
    },
  },
  {
    // A paint value that reads feature-state must keep reading it, or Mapbox
    // can crash its render loop (GlitchTip prod #912). `setPaintPropertySafe`
    // checks that; a direct call skips the check.
    // The map files repeat the hydration race rules: a later
    // no-restricted-syntax replaces the earlier one, it does not add to it.
    files: ["src/components/map/**", "src/lib/map/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...hydrationRaceRules,
        {
          selector: "CallExpression[callee.property.name='setPaintProperty']",
          message: "Use setPaintPropertySafe from ~/lib/map/safe-paint, which checks the feature-state rule.",
        },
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
