# Agent guide: clear-mvp

clear-mvp is the CLEAR web app: the Next.js frontend analysts and field teams use. It is a
backend-for-frontend. Client components call tRPC procedures in `src/server/api/routers/`, and
each procedure calls clear-api's GraphQL with the user's session cookie. Components never call
GraphQL directly. The CLEAR Agent runs here too, server-side.

This file holds what an agent cannot work out from the code. Everything else is in the
[README](./README.md) (code map, stack, conventions, env vars) and
[CONTRIBUTING](./CONTRIBUTING.md) (setup, git flow, secrets). Read those before changing code.

## Commands

Bun is the package manager and runtime for scripts. CI pins Bun 1.3.1.

```bash
bun install --frozen-lockfile   # npm ci fails on a peer-dependency conflict; use bun
bun dev                         # dev server on :3000, needs clear-api running (see README)
bun run check                   # eslint + tsc --noEmit + i18n message check
bun run test                    # unit tests (Vitest); single file: bun run test -- <path>
bun run e2e                     # Playwright suite against a Docker stack; needs ../clear-api
```

On a pull request to `dev` or `prod`, two workflows start in parallel. The unit workflow runs
`bunx vitest run`, `bunx tsc --noEmit`, `node scripts/check-messages.mjs`, then `bun run lint`.
The E2E workflow runs the Playwright smoke suite on its own and does not wait for the unit
workflow. It builds clear-api from `dev`, except for a hotfix pull request into `prod` (head is
not `dev`), which builds it from `prod`. Run `bun run check` and `bun run test` before pushing. Run `bun run e2e` when you touched a page flow, auth, or the
compose files.

After a dev release, `Check / Dev smoke after deploy` signs in on the deployed dev site and
opens Detection (`e2e/deployed`, `playwright.deployed.config.ts`). It is not part of
`bun run e2e`. A failure posts in the deploy Matrix room.

## Gotchas

- `bun test` (no `run`) starts Bun's own test runner, not Vitest. Always `bun run test`.
- A local `next build` fails at "Collecting page data" unless `API_URL` is set. Use
  `API_URL=http://placeholder-set-at-runtime bun run build`, as the Dockerfile does. The build
  rewrites `public/sw.js`; revert that file afterwards.
- ESLint reports warnings on `dev` today. Don't fix unrelated warnings in a feature PR, and don't
  add new ones.
- `.env.local` on a developer machine often points `API_URL` at the remote dev API. The E2E
  script deliberately reads only the Mapbox token from it. Don't "fix" that.
- `NEXT_PUBLIC_*` variables are baked in at image build time and shipped to browsers. Adding one
  means a build arg in `.github/actions/build-image` and an `ARG`/`ENV` pair in the Dockerfile.
  Never put a secret in one.
- `.beads/` is a dead tracker from before Exponential. Don't read it for current work and don't
  file anything there.

## Git flow

- Branch off `dev` and open the pull request against `dev`. Conventional Commits
  (`feat:`, `fix:`, `docs:`, ...). A merge to `dev` builds and deploys the dev environment; a
  merge to `prod` deploys production.
- Write the pull request body from `.github/pull_request_template.md`: keep every heading, in
  order, and fill each one. `gh pr create --body` and `--body-file` skip the template, so copy
  its headings yourself. The `Manual deploy steps` check fails while that section is blank:
  write `None` on its own line, or list each step with its command, a `dev` and a `prod`
  checkbox, and the ticket for the prod step.
- Greptile reviews every pull request, but not every push: small follow-up commits are often
  skipped. The PR merges itself once Greptile has reviewed the head commit with no open P0 or
  P1 and the checks pass. If the automerge bot comments "Greptile hasn't reviewed `<sha>`",
  use the Retrigger link on Greptile's summary comment or ask a person to merge. Fix P1s and
  push rather than arguing in comments. Add the `no-automerge` label only when merge order
  matters, and say why in the body.
- Never force-push to `dev` or `prod`.

## Tracker

Work is tracked in Exponential, workspace `clear`, product `clear`. Not GitHub Issues.

Agents must prefix every CLI call with their own home so writes are attributed to the agent, not
to the developer's personal account:

```bash
HOME=~/.config/agent-homes/claude exponential auth whoami
HOME=~/.config/agent-homes/claude exponential tickets get <cuid>
HOME=~/.config/agent-homes/claude exponential tickets update --id <cuid> --status IN_PROGRESS
```

Link tickets by number, never to the list page:
`https://www.exponential.im/w/clear/products/clear/tickets/<number>`. The `number` field comes
from `tickets get --json`; the `id` cuid is what the CLI takes as `--id`.

## Domain language

[`CONTEXT.md`](./CONTEXT.md) is the glossary and is long. Don't load it whole. Open the section
for the area you are changing:

| Area of the app | CONTEXT.md section |
|---|---|
| `/agent`, the agent drawer, `src/server/agent/` | Agent |
| Signals, events, alerts, crises and how they nest | Detection hierarchy |
| Inbox, review items, proposals, decisions | Review |
| Location challenges, changing a signal's location | Location trust |
| Invite acceptance, first-run welcome flow | Invited-user onboarding |
| Usage tracking and the account-wide opt-out | Usage analytics |
| `/brief`, Briefs and Recipient lists | Brief |
| Moving between detections on the detail pages | Detection detail navigation |
| Basemap, terrain, markers, marker panels | Map foundation, Map marker panels |
| Country scope and framing on the map | Country framing |
| Roads, access constraints, LogIE layers | Map operational layers |
| Contextual layers panel, `contextual.values` | Map contextual layers |
| Foresight | Foresight |
| Situation analysis pages and windows | Situation Analysis |
| Colours and theme tokens | Theming language |

Decisions that constrain how things are built live in [`docs/adr/`](./docs/adr/). The ones that
bite most often: colours come from theme tokens, not hex literals (0002); there is one CLEAR
Agent and NRC Find is a tool it calls (0005); the agent runs in this app, not in clear-api
(0006); team admins decide location challenges (0007).

When you change the domain model, update the matching CONTEXT.md section in the same PR. When
you make a decision that a future reader would otherwise reverse, add an ADR.

## Conventions the reviewer will hold you to

- New user-facing strings go in `messages/en.json` and every other locale. `bun run i18n:check`
  fails CI otherwise.
- Severity thresholds come from `mapSeverity` in `src/lib/types/graphql.ts`. Severity labels
  come from `severityLabels` and theme-aware component colours from `severityColors`, both in
  `src/lib/constants/severity.ts`. Two helpers return fixed hex and do not follow the theme:
  `severityColor` next to `mapSeverity`, and `severityDotColors` in the constants file.
  Disaster-type labels and colours come from `src/lib/disaster-types.ts`. Don't hand-roll
  thresholds.
- New server-side env vars are read through `src/server/env.ts` and documented in
  `.env.example` and the README table.
- A `catch` that turns a failure into an error state on screen calls `reportHandledError` from
  `src/lib/report-handled-error.ts`, with a `feature` and `stage`. Sentry only sees errors that
  throw past us, so a handled error that isn't reported never reaches GlitchTip or Matrix.
- Keep tRPC procedures thin. Business rules belong in clear-api; this app shapes data for the UI.
- Gate shell-fetched state on `useHydrated` (React #418). The app shell fetches
  `teams.myTeams`, `teams.myOrganisations` and `featureFlags.getAll` in the browser only, so the
  server renders them as loading. If one lands before a page's Suspense boundary hydrates, a
  component that branches on it renders markup the server never sent, and React throws #418.
  The unsafe pattern: a component that calls `useTeam`, `useOptionalTeam`, `useActiveTeam`,
  `useWorkingCountry`, `useTeamCountry`, `useScopedCountryOptions`, or the `myTeams` /
  `myOrganisations` query, with no `useHydrated()` call. The safe pattern: call `useHydrated()`
  in the same component and render the loading view until it is true. For flags, use
  `useFeatureFlags` or `useFeatureEnabled`, which do this for you; never query
  `featureFlags.getAll` directly. The ESLint rule `clear/no-ungated-shell-state` fails on the
  unsafe pattern. A component that uses the state only in an effect, an event handler or a query
  input also fails: check `hydrated` there too. Existing cases are in `eslint-suppressions.json`.
- Lint bans React misuse and suppression comments in `src` (CLEAR ADR 0003): the React
  Compiler rules of `eslint-plugin-react-hooks` 7, `eslint-plugin-react-you-might-not-need-an-effect`,
  `setTimeout` / `setInterval` / `requestAnimationFrame`, `eslint-disable` comments, and
  `@ts-ignore` / `@ts-expect-error`. Use derived state, an event handler or a query hook
  instead (react.dev, "You Might Not Need an Effect"). Fix the code; do not add a comment
  that turns the rule off. The old violations are frozen in `eslint-suppressions.json`. Never
  raise a count there. When you remove a violation, run `bunx eslint . --prune-suppressions`
  in the same PR, or lint fails on the stale entry.

## Related repositories

clear-api (GraphQL backend, the schema of record), clear-pipeline (signal ingestion),
clear-infra (deploys). They are siblings of this repo on a developer machine. The E2E stack
expects clear-api at `../clear-api`.
