import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";

/**
 * The sidebar's list and the account menu: Analysis is in the list at
 * /analysis, Metrics is not a nav entry (it is an admin page), and the Inbox
 * opens from the account menu for the readers the Inbox page admits.
 */

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("next/link", () => ({
  default: React.forwardRef<HTMLAnchorElement, React.ComponentPropsWithoutRef<"a">>(function LinkMock(props, ref) {
    return <a ref={ref} {...props} />;
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSelectedLayoutSegments: () => ["detection"],
  useSearchParams: () => new URLSearchParams(),
}));

const stub = () => null;
vi.mock("~/components/feedback-modal", () => ({ FeedbackModal: stub }));
vi.mock("~/components/notifications-bell", () => ({ NotificationsBell: stub }));
vi.mock("~/components/sidebar-country-picker", () => ({ SidebarCountryPicker: stub }));
vi.mock("~/components/ui/nrc-logo-mark", () => ({ NrcLogoMark: stub }));
vi.mock("~/components/ui/sliding-nav-indicator", () => ({ SlidingNavIndicator: stub }));
vi.mock("~/hooks/use-sliding-nav-indicator", () => ({ useSlidingNavIndicator: () => null }));
vi.mock("~/components/agent/agent-provider", () => ({ clearAgentSession: vi.fn() }));
vi.mock("~/components/page-transition", () => ({ usePageTransition: () => ({ beginPageTransition: vi.fn() }) }));
vi.mock("~/lib/auth-client", () => ({ authClient: { signOut: vi.fn() } }));
vi.mock("~/lib/service-worker-caches", () => ({ clearSignedInCaches: vi.fn() }));

let flags: Record<string, boolean> = {};
vi.mock("~/components/feature-flags-provider", () => ({ useFeatureFlags: () => ({ flags }) }));

type Membership = { role: string };
let user: { email: string; role: string; teamMemberships: Membership[] } | undefined;
let proposed = 0;
const count = (n: () => number) => ({
  useQuery: (_input: unknown, opts: { enabled: boolean }) => ({ data: opts.enabled ? { count: n(), capped: false } : undefined }),
});
vi.mock("~/trpc/react", () => ({
  api: {
    auth: { me: { useQuery: () => ({ data: user ? { user } : undefined }) } },
    tasks: { reviewCount: count(() => proposed) },
    locationChallenge: { toDecideCount: count(() => 0) },
    placeNames: { queueCount: count(() => 0) },
  },
}));

const { NavSidebar } = await import("./nav-sidebar");

function renderNav() {
  return render(
    <MantineProvider>
      <NavSidebar />
    </MantineProvider>,
  );
}

const person = (role: string, ...teamRoles: string[]) => ({
  email: "reader@example.org",
  role,
  teamMemberships: teamRoles.map((r) => ({ role: r })),
});

/** The hrefs in the sidebar's list of sections. */
function listHrefs() {
  const nav = screen.getByRole("navigation");
  return within(nav).getAllByRole("link").map((a) => a.getAttribute("href"));
}

/** Opens the account menu; returns each entry's href (null for Sign out, a button). */
async function openAccountMenu() {
  fireEvent.click(screen.getByTestId("account-menu"));
  const menu = await screen.findByRole("menu", { hidden: true });
  const hrefs = within(menu).getAllByRole("menuitem", { hidden: true }).map((i) => i.getAttribute("href"));
  return { menu, hrefs };
}

describe("NavSidebar", () => {
  afterEach(() => {
    cleanup();
    flags = {};
    user = undefined;
    proposed = 0;
  });

  it("lists Analysis at /analysis, and neither Insights, Metrics nor the Inbox", () => {
    user = person("admin");
    renderNav();
    const hrefs = listHrefs();
    expect(hrefs).toContain("/analysis");
    expect(hrefs).not.toContain("/insights");
    expect(hrefs).not.toContain("/metrics");
    expect(hrefs).not.toContain("/admin/metrics");
    expect(hrefs).not.toContain("/inbox");
    expect(within(screen.getByRole("navigation")).getByText("items.analysis")).toBeInTheDocument();
  });

  it("opens the Inbox from the account menu, above Admin and Settings, with its count", async () => {
    user = person("admin");
    proposed = 3;
    renderNav();
    // The count is in view while the menu is closed.
    expect(screen.getByTestId("account-inbox-count")).toHaveTextContent("3");

    const { menu, hrefs } = await openAccountMenu();
    expect(hrefs).toEqual(["/inbox", "/admin", "/profile", null]);
    expect(within(menu).getByTestId("nav-badge-inbox")).toHaveTextContent("3");
  });

  it.each([
    ["a team analyst", person("member", "analyst")],
    ["a team admin", person("member", "team_admin")],
    ["an emergency response manager", person("member", "emergency_response_manager")],
  ])("shows the Inbox entry to %s, and no Admin entry", async (_label, reader) => {
    user = reader;
    renderNav();
    const { hrefs } = await openAccountMenu();
    expect(hrefs).toEqual(["/inbox", "/profile", null]);
  });

  it("shows no Inbox entry to a member with no deciding role", async () => {
    user = person("member", "member");
    renderNav();
    expect(screen.getByTestId("account-inbox-count")).not.toHaveTextContent(/\d/);
    const { hrefs } = await openAccountMenu();
    expect(hrefs).toEqual(["/profile", null]);
  });

  it("hides the Inbox entry from an emergency response manager while hotline_inbox is off", async () => {
    user = person("member", "emergency_response_manager");
    flags = { hotline_inbox: false };
    renderNav();
    const { hrefs } = await openAccountMenu();
    expect(hrefs).toEqual(["/profile", null]);
  });
});
