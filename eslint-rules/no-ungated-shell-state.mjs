// Hydration race (React #418). The app shell starts teams.myTeams,
// teams.myOrganisations and featureFlags.getAll in the browser, so the server
// renders their results as "loading". If a result lands before a page's
// Suspense boundary hydrates, a component that branches on it hydrates with
// markup the server never sent, and React throws #418. A component that reads
// one of these sources must call useHydrated() and render the server view
// until it is true. Feature flags are safe through useFeatureFlags and
// useFeatureEnabled, which do this for you.
//
// This is its own rule, not more no-restricted-syntax selectors, because
// suppressions are counted per rule: a removed timer would make room for a new
// ungated read.

const shellStateReads = [
  "CallExpression[callee.name=/^(useTeam|useOptionalTeam|useActiveTeam|useWorkingCountry|useTeamCountry|useScopedCountryOptions)$/]",
  "CallExpression[callee.property.name=/^use(Suspense)?Query$/][callee.object.property.name=/^(myTeams|myOrganisations)$/]",
].join(", ");

const rawFlagsRead =
  "CallExpression[callee.object.property.name='getAll'][callee.object.object.property.name='featureFlags']";

export const noUngatedShellState = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      ungated:
        "This reads state the app shell fetches in the browser. Call useHydrated() from ~/hooks/use-hydrated in this component and render the loading view until it is true, or React can throw #418 (see eslint-rules/no-ungated-shell-state.mjs).",
      rawFlags:
        "Use useFeatureFlags or useFeatureEnabled from ~/components/feature-flags-provider. They hold the defaults until hydration ends, so React cannot throw #418.",
    },
  },
  create(context) {
    // One entry per open function, so a gate covers only its own function and
    // not the component around it or inside it.
    const functions = [];
    return {
      ":function": () => functions.push({ gated: false, reads: [] }),
      "CallExpression[callee.name='useHydrated']": () => {
        const current = functions.at(-1);
        if (current) current.gated = true;
      },
      [shellStateReads]: (node) => functions.at(-1)?.reads.push(node),
      [rawFlagsRead]: (node) => context.report({ node, messageId: "rawFlags" }),
      ":function:exit": () => {
        const { gated, reads } = functions.pop();
        if (!gated) for (const node of reads) context.report({ node, messageId: "ungated" });
      },
    };
  },
};
