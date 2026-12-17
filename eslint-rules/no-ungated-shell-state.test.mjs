import { RuleTester } from "eslint";
import { describe, it } from "vitest";
import { noUngatedShellState } from "./no-ungated-shell-state.mjs";

RuleTester.describe = describe;
RuleTester.it = it;

const ungated = { messageId: "ungated" };

new RuleTester().run("no-ungated-shell-state", noUngatedShellState, {
  valid: [
    "function Page() { const hydrated = useHydrated(); const { teams } = useTeam(); return hydrated ? teams : null; }",
    // The gate can come after the read.
    "const Page = () => { const { teams } = useTeam(); const hydrated = useHydrated(); return hydrated ? teams : null; }",
    "function Page() { useHydrated(); return api.teams.myTeams.useQuery(); }",
    "function Page() { return useFeatureEnabled('map'); }",
    "function Page() { return api.events.list.useQuery(); }",
  ],
  invalid: [
    { code: "function Page() { return useTeam().teams; }", errors: [ungated] },
    { code: "function Page() { return api.teams.myTeams.useQuery(); }", errors: [ungated] },
    { code: "function Page() { return api.teams.myOrganisations.useSuspenseQuery(); }", errors: [ungated] },
    {
      code: "function Page() { useHydrated(); return api.featureFlags.getAll.useQuery(); }",
      errors: [{ messageId: "rawFlags" }],
    },
    // A gate in a nested component does not cover the outer one.
    {
      code: "function Page() { useTeam(); function Child() { useHydrated(); } return Child; }",
      errors: [ungated],
    },
    // A gate in the outer component does not cover a nested one.
    {
      code: "function Page() { useHydrated(); function Child() { return useTeam(); } return Child; }",
      errors: [ungated],
    },
  ],
});
