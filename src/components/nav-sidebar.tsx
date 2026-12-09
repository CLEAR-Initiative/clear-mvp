"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSelectedLayoutSegments, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Box, Text, Badge, Indicator, UnstyledButton, Tooltip, Menu, Drawer } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { FeedbackModal } from "~/components/feedback-modal";
import {
  IconLayoutDashboard,
  IconTarget,
  IconInbox,
  IconChartPie,
  IconUser,
  IconCurrencyDollar,
  IconBook,
  IconMapPin,
  IconStack2,
  IconLogout,
  IconSettings,
  IconDoorExit,
  IconShieldCog,
  IconSpeakerphone,
  IconSparkles,
  IconChevronLeft,
  IconChevronRight,
  IconMenu2,
  IconX,
} from "@tabler/icons-react";
import { cn } from "~/lib/utils";
import { clearAgentSession } from "~/components/agent/agent-provider";
import { clearAnalysisCollaboration } from "~/lib/analysis-collaboration";
import { clearSignedInCaches } from "~/lib/service-worker-caches";
import { authClient } from "~/lib/auth-client";
import { NrcLogoMark } from "~/components/ui/nrc-logo-mark";
import { colors, fontSizesPx, spacingPx } from "~/lib/tokens";
import { api } from "~/trpc/react";
import { useFeatureFlags } from "~/components/feature-flags-provider";
import { isEmergencyResponseManager, isPlatformAdmin } from "~/lib/roles";
import { inboxAccess } from "~/lib/inbox-access";
import { isMapNavOverlay, useOptimisticNavSegment } from "~/hooks/use-optimistic-nav-segment";
import { useSlidingNavIndicator } from "~/hooks/use-sliding-nav-indicator";
import { SlidingNavIndicator } from "~/components/ui/sliding-nav-indicator";
import { usePageTransition } from "~/components/page-transition";
import { isModifiedNavClick } from "~/components/page-transition-intent";
import { mapNavHrefFromFocusSession, readMapFocusSession } from "~/lib/map-focus-session";
import { NAV_COLLAPSED_W_PX, NAV_EXPANDED_W_PX } from "~/lib/is-map-path";
import { setNavCollapsedCookie } from "~/lib/nav-collapsed-cookie";
import { inboxBadgeLabel, useInboxUnread } from "~/lib/inbox-badge";
import { NAV_ROUTES, type NavItemKey } from "~/lib/nav-routes";
import { NotificationsBell } from "~/components/notifications-bell";
import { SidebarCountryPicker } from "~/components/sidebar-country-picker";

interface NavVisibility {
  isAdmin: boolean;
  role: string | null | undefined;
  flags: Record<string, boolean>;
}

type NavLabelKey = NavItemKey;

interface NavItem {
  labelKey: NavLabelKey;
  href: string;
  icon: React.ElementType;
  featureKey?: string;
  disabled?: boolean;
  demo?: boolean;
  /** Hidden entirely for non-admin users */
  adminOnly?: boolean;
  /** Shown but greyed out with "Coming Soon" for non-admin users */
  comingSoonForNonAdmin?: boolean;
}

/** Whether `item` shows for this reader. */
function isItemVisible(item: NavItem, ctx: NavVisibility): boolean {
  if (item.adminOnly && !ctx.isAdmin) return false;
  return item.featureKey ? (ctx.flags[item.featureKey] ?? true) : true;
}

/** The Map href keeps an in-session focus chip (#582). */
function resolveNavHref(item: NavItem): string {
  if (item.labelKey !== "map") return item.href;
  return mapNavHrefFromFocusSession(readMapFocusSession());
}

interface NavSection {
  titleKey: "main" | "resources";
  items: NavItem[];
  /** Hide the entire section for non-admin users */
  adminOnly?: boolean;
}

const navSections: NavSection[] = [
  {
    titleKey: "main",
    items: [
      { labelKey: "overview", href: NAV_ROUTES.overview, icon: IconLayoutDashboard, featureKey: "overview" },
      { labelKey: "detection", href: NAV_ROUTES.detection, icon: IconTarget, featureKey: "detection" },
      { labelKey: "map", href: NAV_ROUTES.map, icon: IconMapPin, featureKey: "crisis_map" },
      { labelKey: "crises", href: NAV_ROUTES.crises, icon: IconStack2, featureKey: "crisis" },
      { labelKey: "analysis", href: NAV_ROUTES.analysis, icon: IconChartPie },
      { labelKey: "operations", href: NAV_ROUTES.operations, icon: IconUser, featureKey: "operations", adminOnly: true },
      { labelKey: "cash", href: NAV_ROUTES.cash, icon: IconCurrencyDollar, featureKey: "cash_assistance", adminOnly: true },
    ],
  },
  {
    titleKey: "resources",
    items: [
      { labelKey: "knowledge", href: NAV_ROUTES.knowledge, icon: IconBook, featureKey: "knowledge_hub", comingSoonForNonAdmin: true },
    ],
  },
];

const EXPANDED_W = NAV_EXPANDED_W_PX;
const COLLAPSED_W = NAV_COLLAPSED_W_PX;
const TRANSITION = "200ms ease";



export function NavSidebar({
  initialCollapsed = false,
}: {
  /** SSR cookie so hard refresh matches persisted width (no expand flash). */
  initialCollapsed?: boolean;
}) {
  const t = useTranslations("nav");
  const tBadges = useTranslations("common.badges");
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [mobileOpen, { close: closeMobile, toggle: toggleMobile }] = useDisclosure(false);
  const [feedbackOpen, { open: openFeedback, close: closeFeedback }] = useDisclosure(false);
  const segments = useSelectedLayoutSegments();
  const searchParams = useSearchParams();
  const activeSegment = segments[0] ?? "";
  const referrer = searchParams.get("from");
  const {
    displaySegment: effectiveSegment,
    setOptimisticSegment,
  } = useOptimisticNavSegment(activeSegment, referrer);
  // Frost overlay only on the real /map route — not while optimism highlights
  // Map during a click away from Detection/Overview (#504). Detail `?from=map`
  // still highlights Map via effectiveSegment but stays solid in-flow.
  // While on /map, overlay stays even if optimism leaves — dropping it early
  // flex-resizes the Mapbox canvas (white flash).
  const isMapRoute = isMapNavOverlay(activeSegment);
  const { beginPageTransition } = usePageTransition();
  const desktopNavRef = useRef<HTMLElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);
  const desktopIndicator = useSlidingNavIndicator(
    desktopNavRef,
    effectiveSegment || null,
    collapsed,
  );
  const mobileIndicator = useSlidingNavIndicator(
    mobileNavRef,
    effectiveSegment || null,
    mobileOpen,
  );

  const router = useRouter();
  const { data: authData } = api.auth.me.useQuery(undefined, { staleTime: 60_000 });
  const role = authData?.user?.role;
  const isAdmin = isPlatformAdmin(role);
  const teamMemberships = authData?.user?.teamMemberships;
  const isErm = isEmergencyResponseManager(teamMemberships);
  const { flags } = useFeatureFlags();
  // The Inbox opens from the account menu. The same rule as the page gate:
  // community signals for admins, team admins and ERMs, proposed signals for
  // deciders, each behind its flag.
  const reviewAccess = inboxAccess({
    role,
    teamMemberships,
    isErm,
    hotlineInbox: flags.hotline_inbox ?? true,
    impactPriorReview: flags.impact_prior_review ?? true,
  });
  const visibility: NavVisibility = { isAdmin, role, flags };

  // The Inbox badge: proposed signals this decider has not opened yet.
  // Until the Inbox has measured that, it is the server queue (ids only;
  // capped at clear-api's page maximum, shown as "200+"). After that, the
  // measurement follows later polls: new proposals and other reviewers'
  // decisions move the badge by the change in the server total. Open
  // Location challenges the reader decides add to it until decided.
  const proposedCount = api.tasks.reviewCount.useQuery(undefined, {
    enabled: reviewAccess.proposals,
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
  const locationCount = api.locationChallenge.toDecideCount.useQuery(undefined, {
    enabled: reviewAccess.locations,
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
  // Open unresolved place names the reader may resolve add to it too.
  const placeCount = api.placeNames.queueCount.useQuery(undefined, {
    enabled: reviewAccess.places,
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
  const liveUnread = useInboxUnread(proposedCount.data?.count);
  const inboxBadge = inboxBadgeLabel({
    proposals: reviewAccess.proposals ? (liveUnread ?? proposedCount.data?.count) : undefined,
    proposalsCapped: reviewAccess.proposals && liveUnread == null && !!proposedCount.data?.capped,
    locations: reviewAccess.locations ? locationCount.data?.count : undefined,
    locationsCapped: reviewAccess.locations && !!locationCount.data?.capped,
    places: reviewAccess.places ? placeCount.data?.count : undefined,
  });
  // The count shows on the menu's Inbox entry and on the account card, so it
  // is in view while the menu is closed.
  const showInboxBadge = reviewAccess.any && !!inboxBadge;

  // Publish overlay width before paint. Keep motion flag out of this cleanup —
  // clearing it on every collapse/expand disabled chrome `left` transitions.
  useLayoutEffect(() => {
    const w = `${collapsed ? COLLAPSED_W : EXPANDED_W}px`;
    document.documentElement.style.setProperty("--clear-nav-w", w);
    document.body.dataset.navOverlay = isMapRoute ? "true" : "false";
    if (collapsed) {
      document.body.dataset.navCollapsed = "true";
    } else {
      delete document.body.dataset.navCollapsed;
    }
  }, [collapsed, isMapRoute]);

  useLayoutEffect(() => {
    return () => {
      document.documentElement.style.removeProperty("--clear-nav-w");
      delete document.body.dataset.navOverlay;
      delete document.body.dataset.navOffsetMotion;
      delete document.body.dataset.navCollapsed;
    };
  }, []);

  // Enable left transitions only after a committed paint — collapse/expand
  // still animates; first map paint does not. Double rAF: a single rAF runs
  // before paint and can still interpolate from the pre-overlay left (#571).
  useEffect(() => {
    if (!isMapRoute) {
      delete document.body.dataset.navOffsetMotion;
      return;
    }
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        document.body.dataset.navOffsetMotion = "true";
      });
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [isMapRoute]);

  const handleLogout = async () => {
    try { await authClient.signOut(); } catch { /* ignore */ }
    // Don't wipe localStorage / sessionStorage indiscriminately — that was
    // erasing the feature-flag overrides cache and any other persisted UI
    // preferences. Better Auth manages the session cookie, and the hard
    // redirect below tears down all in-memory React state. If a specific
    // app key ever needs clearing on sign-out, remove it explicitly here.
    clearAgentSession(); // the active Agent Thread belongs to this user
    clearAnalysisCollaboration();
    await clearSignedInCaches(); // the service worker's copies of this user's pages and data
    window.location.href = "/auth/login";
  };


  // Text labels: fade out instantly on collapse, fade in after drawer has widened
  const labelStyle: React.CSSProperties = {
    opacity: collapsed ? 0 : 1,
    transition: collapsed ? "opacity 80ms ease" : "opacity 100ms ease 160ms",
    whiteSpace: "nowrap",
    overflow: "hidden",
  };

  return (
    <>
      {/* Mobile hamburger — right side; sits above the sheet so it can toggle closed */}
      <Box
        hiddenFrom="sm"
        style={{
          position: "fixed",
          top: 12,
          insetInlineEnd: 12,
          zIndex: 401,
        }}
      >
        <UnstyledButton
          onClick={toggleMobile}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          style={{
            width: 40,
            height: 40,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 8,
            background: colors.bgWhite,
            border: `1px solid ${colors.border}`,
            boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
          }}
        >
          {mobileOpen ? (
            <IconX size={22} style={{ color: colors.textSecondary }} />
          ) : (
            <IconMenu2 size={22} style={{ color: colors.textSecondary }} />
          )}
        </UnstyledButton>
      </Box>

      {/* Mobile menu — fullscreen sheet, bottom → top (not a side drawer). */}
      <Drawer
        opened={mobileOpen}
        onClose={closeMobile}
        position="bottom"
        size="100%"
        withCloseButton={false}
        hiddenFrom="sm"
        zIndex={400}
        transitionProps={{ transition: "slide-up", duration: 280, timingFunction: "cubic-bezier(0.32, 0.72, 0, 1)" }}
        styles={{
          body: { padding: 0, height: "100%", display: "flex", flexDirection: "column" },
          content: {
            background: colors.bgWhite,
            borderRadius: 0,
            maxHeight: "100dvh",
          },
          inner: { padding: 0 },
        }}
      >
        {/* Mobile sheet header — leave room for the floating close (burger) button */}
        <Box
          style={{
            height: 64,
            borderBottom: `1px solid ${colors.border}`,
            display: "flex",
            alignItems: "center",
            padding: spacingPx[5],
            paddingInlineEnd: 56,
            paddingTop: "max(12px, env(safe-area-inset-top, 0px))",
            gap: spacingPx[5],
            flexShrink: 0,
          }}
        >
          <NrcLogoMark size={32} />
          <Box style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
            <Text fw={700} style={{ fontSize: fontSizesPx.xl, color: colors.textPrimary, fontFamily: "Calibri, 'Trebuchet MS', sans-serif" }}>CLEAR</Text>
            <SidebarCountryPicker />
          </Box>
        </Box>

        {/* Mobile drawer nav */}
        <Box
          ref={mobileNavRef}
          component="nav"
          style={{ flex: 1, overflowY: "auto", padding: spacingPx[3], position: "relative" }}
        >
          <SlidingNavIndicator box={mobileIndicator} variant="sidebar" />
          {navSections.map((section) => {
            if (section.adminOnly && !isAdmin) return null;
            const visibleItems = section.items.filter((item) => isItemVisible(item, visibility));
            if (visibleItems.length === 0) return null;
            return (
              <Box key={section.titleKey} mb={spacingPx[5]}>
                <Box style={{ height: 28, display: "flex", alignItems: "flex-end", paddingBottom: 4 }}>
                  <Text fw={600} tt="uppercase" px={spacingPx[3]} style={{ letterSpacing: "0.07em", fontSize: fontSizesPx["2xs"], color: colors.textMuted }}>
                    {t(`sections.${section.titleKey}`)}
                  </Text>
                </Box>
                {visibleItems.map((item) => {
                  const isDisabled = item.disabled || (!isAdmin && !!item.comingSoonForNonAdmin);
                  const itemSegment = item.href.replace(/^\//, "");
                  const href = resolveNavHref(item);
                  const isActive = !isDisabled && effectiveSegment === itemSegment;
                  const Icon = item.icon;
                  const content = (
                    <Box
                      style={{
                        display: "flex", alignItems: "center", gap: spacingPx[4],
                        padding: `${spacingPx[4]}px ${spacingPx[3]}px`, borderRadius: 6,
                        cursor: isDisabled ? "not-allowed" : "pointer",
                        opacity: isDisabled ? 0.45 : 1,
                        background: "transparent",
                        borderInlineStart: "2px solid transparent",
                        color: isActive ? colors.accent : colors.textSecondary,
                        minHeight: 44,
                        transition: "color 180ms ease-out",
                      }}
                      component="div"
                    >
                      <Icon size={20} style={{ flexShrink: 0, opacity: isActive ? 1 : 0.6, transition: "opacity 180ms ease-out" }} />
                      <Text fw={isActive ? 600 : 500} style={{ fontSize: fontSizesPx.lg, flex: 1 }}>{t(`items.${item.labelKey}`)}</Text>
                      {isDisabled && <Badge size="xs" variant="light" color="gray" style={{ fontSize: fontSizesPx["2xs"] }}>{tBadges("soon")}</Badge>}
                      {!isDisabled && item.demo && <Badge size="xs" variant="light" color="accent" style={{ fontSize: fontSizesPx["2xs"] }}>{tBadges("demo")}</Badge>}
                    </Box>
                  );
                  return isDisabled ? (
                    <Box key={item.href}>{content}</Box>
                  ) : (
                    <Link
                      key={item.href}
                      href={href}
                      data-nav-segment={itemSegment}
                      onClick={(e) => {
                        if (isModifiedNavClick(e)) return;
                        setOptimisticSegment(itemSegment);
                        beginPageTransition(href);
                        closeMobile();
                      }}
                      style={{ textDecoration: "none", display: "block", color: "inherit", position: "relative", zIndex: 1 }}
                    >
                      {content}
                    </Link>
                  );
                })}
              </Box>
            );
          })}
        </Box>

        {/* Mobile drawer footer — flat actions (no nested Menu; Sign out always visible). */}
        <Box
          style={{
            borderTop: `1px solid ${colors.border}`,
            padding: spacingPx[3],
            paddingBottom: `max(${spacingPx[3]}px, env(safe-area-inset-bottom, 0px))`,
            flexShrink: 0,
          }}
        >
          <NotificationsBell variant="drawer" onNavigate={closeMobile} />

          <UnstyledButton
            component={Link}
            href="/whats-new"
            onClick={closeMobile}
            style={{
              display: "flex",
              alignItems: "center",
              gap: spacingPx[3],
              padding: spacingPx[3],
              width: "100%",
              borderRadius: 6,
              color: colors.textSecondary,
              marginBottom: spacingPx[1],
              background: "transparent",
              minHeight: 44,
              textDecoration: "none",
            }}
            className="hover:bg-[var(--color-bg-muted)] transition-colors"
          >
            <IconSparkles size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
            <Text fw={500} style={{ fontSize: fontSizesPx.lg }}>{t("whatsNew")}</Text>
          </UnstyledButton>

          <UnstyledButton
            onClick={() => { closeMobile(); openFeedback(); }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: spacingPx[3],
              padding: spacingPx[3],
              width: "100%",
              borderRadius: 6,
              color: colors.textSecondary,
              marginBottom: spacingPx[1],
              background: "transparent",
              minHeight: 44,
            }}
            className="hover:bg-[var(--color-bg-muted)] transition-colors"
          >
            <IconSpeakerphone size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
            <Text fw={500} style={{ fontSize: fontSizesPx.lg }}>{t("feedback")}</Text>
          </UnstyledButton>

          {reviewAccess.any && (
            <UnstyledButton
              component={Link}
              href={NAV_ROUTES.inbox}
              onClick={closeMobile}
              data-testid="nav-inbox"
              style={{
                display: "flex",
                alignItems: "center",
                gap: spacingPx[3],
                padding: spacingPx[3],
                width: "100%",
                borderRadius: 6,
                color: colors.textSecondary,
                marginBottom: spacingPx[1],
                background: "transparent",
                minHeight: 44,
                textDecoration: "none",
              }}
              className="hover:bg-[var(--color-bg-muted)] transition-colors"
            >
              <IconInbox size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
              <Text fw={500} style={{ fontSize: fontSizesPx.lg, flex: 1 }}>{t("items.inbox")}</Text>
              {showInboxBadge && (
                <Badge size="xs" variant="filled" color="accent" circle data-testid="nav-badge-inbox" style={{ fontSize: fontSizesPx["2xs"] }}>
                  {inboxBadge}
                </Badge>
              )}
            </UnstyledButton>
          )}

          {isAdmin && (
            <UnstyledButton
              component={Link}
              href="/admin"
              onClick={closeMobile}
              style={{
                display: "flex",
                alignItems: "center",
                gap: spacingPx[3],
                padding: spacingPx[3],
                width: "100%",
                borderRadius: 6,
                color: colors.textSecondary,
                marginBottom: spacingPx[1],
                background: "transparent",
                minHeight: 44,
                textDecoration: "none",
              }}
              className="hover:bg-[var(--color-bg-muted)] transition-colors"
            >
              <IconShieldCog size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
              <Text fw={500} style={{ fontSize: fontSizesPx.lg }}>{t("admin")}</Text>
            </UnstyledButton>
          )}

          <UnstyledButton
            component={Link}
            href="/profile"
            onClick={closeMobile}
            style={{
              display: "flex",
              alignItems: "center",
              gap: spacingPx[3],
              padding: spacingPx[3],
              width: "100%",
              borderRadius: 6,
              color: colors.textSecondary,
              marginBottom: spacingPx[1],
              background: "transparent",
              minHeight: 44,
              textDecoration: "none",
            }}
            className="hover:bg-[var(--color-bg-muted)] transition-colors"
          >
            <IconSettings size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
            <Text fw={500} style={{ fontSize: fontSizesPx.lg }}>{t("settings")}</Text>
          </UnstyledButton>

          {authData?.user && (
            <Box
              style={{
                display: "flex",
                alignItems: "center",
                gap: spacingPx[3],
                padding: spacingPx[2],
                borderRadius: 8,
                background: "var(--color-bg-elevated)",
                border: "1px solid var(--color-border)",
                width: "100%",
                marginTop: spacingPx[2],
                marginBottom: spacingPx[2],
              }}
            >
              <Box
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9999,
                  border: "1px solid var(--color-accent)",
                  background: "var(--color-accent-light)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Text fw={600} size="sm" c="var(--color-accent)">
                  {authData.user.email?.[0]?.toUpperCase() ?? "U"}
                </Text>
              </Box>
              <Box style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
                <Text
                  size="xs"
                  fw={500}
                  c="var(--color-text-primary)"
                  style={{
                    lineHeight: 1.3,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {authData.user.email}
                </Text>
                <Text
                  size="10px"
                  c="var(--color-text-muted)"
                  style={{
                    lineHeight: 1.5,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {isAdmin ? "Admin Account" : "User Account"}
                </Text>
              </Box>
            </Box>
          )}

          <UnstyledButton
            onClick={() => { void handleLogout(); }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: spacingPx[3],
              padding: spacingPx[3],
              width: "100%",
              borderRadius: 6,
              color: colors.critical,
              background: "transparent",
              minHeight: 44,
            }}
            className="hover:bg-[var(--color-bg-muted)] transition-colors"
          >
            <IconDoorExit size={18} style={{ flexShrink: 0 }} />
            <Text fw={600} style={{ fontSize: fontSizesPx.lg }}>{t("signOut")}</Text>
          </UnstyledButton>
        </Box>
      </Drawer>

      {/* Desktop sidebar — on /map: fixed frost overlay so map shows through and
          collapse does not resize the Mapbox canvas (white flash). */}
      <Box
        component="aside"
        data-tour="nav-sidebar"
        visibleFrom="sm"
        style={{
          width: collapsed ? COLLAPSED_W : EXPANDED_W,
          // Keep layout slot on non-map routes; overlay mode is out-of-flow.
          minWidth: isMapRoute ? undefined : (collapsed ? COLLAPSED_W : EXPANDED_W),
          height: "100vh",
        position: isMapRoute ? "fixed" : "sticky",
        top: 0,
        left: isMapRoute ? 0 : undefined,
        zIndex: isMapRoute ? 40 : undefined,
        display: "flex",
        flexDirection: "column",
        background: isMapRoute
          ? "var(--map-frost-bg)"
          : colors.bgWhite,
        backdropFilter: isMapRoute ? "var(--map-frost-blur)" : undefined,
        WebkitBackdropFilter: isMapRoute ? "var(--map-frost-blur)" : undefined,
        borderInlineEnd: `1px solid ${isMapRoute ? "var(--map-frost-border)" : colors.border}`,
          transition: `width ${TRANSITION}, min-width ${TRANSITION}`,
          overflow: "hidden",
          flexShrink: 0,
        }}
      >
        {/* ── Logo + toggle ─────────────────────────────────────── */}
        <Box
        style={{
          minHeight: 64,
          borderBottom: `1px solid ${isMapRoute ? "var(--map-frost-border)" : colors.border}`,
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            padding: spacingPx[5],
            flexShrink: 0,
            background: isMapRoute ? "transparent" : colors.bgWhite,
          }}
        >
          <Box style={{ display: "flex", flexDirection: "column", overflow: "hidden", width: collapsed ? 32 : 150, flexShrink: 0, transition: `width ${TRANSITION}` }}>
          <Box style={{ display: "flex", alignItems: "center", gap: spacingPx[5] }}>
            {/* Logo stays visible in both states */}
            <NrcLogoMark size={32} />
            <Text
              fw={700}
              style={{
                fontSize: fontSizesPx.xl,
                letterSpacing: "0.0em",
                userSelect: "none",
                color: colors.textPrimary,
                fontFamily: "Calibri, 'Trebuchet MS', sans-serif",
                marginTop: 7,
                ...labelStyle,
              }}
            >
              CLEAR
            </Text>
          </Box>
            {/* Country picker: under the wordmark, or under the logo when collapsed */}
            <Box style={{ paddingInlineStart: collapsed ? 0 : 32 + spacingPx[5], transition: `padding ${TRANSITION}` }}>
              <SidebarCountryPicker collapsed={collapsed} />
            </Box>
          </Box>

          <Tooltip label={collapsed ? t("expand") : t("collapse")} position="right" withArrow>
            <UnstyledButton
              onClick={() => {
                setCollapsed((v) => {
                  const next = !v;
                  setNavCollapsedCookie(next);
                  return next;
                });
              }}
              style={{
                width: 28,
                height: 28,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 6,
                color: colors.textMuted,
                flexShrink: 0,
                marginTop: 5,
              }}
              className="hover:bg-[var(--color-bg-muted)] transition-colors"
            >
              {collapsed ? <IconChevronRight size={16} /> : <IconChevronLeft size={16} />}
            </UnstyledButton>
          </Tooltip>
        </Box>

        {/* ── Navigation ────────────────────────────────────────── */}
        <Box
          ref={desktopNavRef}
          component="nav"
          style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: `${spacingPx[3]}px ${spacingPx[3]}px`, position: "relative" }}
        >
          <SlidingNavIndicator box={desktopIndicator} variant="sidebar" />
          {navSections.map((section) => {
            if (section.adminOnly && !isAdmin) return null;
            const visibleItems = section.items.filter((item) => isItemVisible(item, visibility));
            if (visibleItems.length === 0) return null;
            return (
              <Box key={section.titleKey} mb={spacingPx[5]}>
                {/* Section label - always in DOM, fades out */}
                <Box style={{ height: 28, display: "flex", alignItems: "flex-end", paddingBottom: 4 }}>
                  <Text
                    fw={600}
                    tt="uppercase"
                    px={spacingPx[3]}
                    style={{
                      letterSpacing: "0.07em",
                      fontSize: fontSizesPx["2xs"],
                      color: colors.textMuted,
                      ...labelStyle,
                    }}
                  >
                    {t(`sections.${section.titleKey}`)}
                  </Text>
                </Box>

                {visibleItems.map((item) => {
                  const isDisabled = item.disabled || (!isAdmin && !!item.comingSoonForNonAdmin);
                  const itemSegment = item.href.replace(/^\//, "");
                  const href = resolveNavHref(item);
                  const isActive = !isDisabled && effectiveSegment === itemSegment;
                  const Icon = item.icon;

                  const row = (
                    <Box
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: spacingPx[4],
                        padding: `${spacingPx[4]}px ${spacingPx[3]}px`,
                        borderRadius: 6,
                        position: "relative",
                        cursor: isDisabled ? "not-allowed" : "pointer",
                        opacity: isDisabled ? 0.45 : 1,
                        background: "transparent",
                        borderInlineStart: "2px solid transparent",
                        textDecoration: "none",
                        color: isActive ? colors.accent : colors.textSecondary,
                        transition: "color 180ms ease-out",
                      }}
                      className={cn(
                        !isDisabled &&
                          !isActive &&
                          // Prefer --map-frost-hover-text on map frost (softens);
                          // falls back to primary off-map (brightens).
                          "hover:bg-[var(--color-bg-muted)] hover:!text-[var(--map-frost-hover-text,var(--color-text-primary))]",
                      )}
                      component="div"
                    >
                      <Icon size={20} style={{ flexShrink: 0, opacity: isActive ? 1 : 0.6, transition: "opacity 180ms ease-out" }} />

                      <Text
                        fw={isActive ? 600 : 500}
                        style={{ fontSize: fontSizesPx.lg, flex: 1, ...labelStyle }}
                      >
                        {t(`items.${item.labelKey}`)}
                      </Text>

                      {isDisabled && (
                        <Badge
                          size="xs"
                          variant="light"
                          color="gray"
                          style={{ fontSize: fontSizesPx["2xs"], fontWeight: 500, padding: "0 5px", flexShrink: 0, ...labelStyle }}
                        >
                          {tBadges("soon")}
                        </Badge>
                      )}

                      {!isDisabled && item.demo && (
                        <Badge
                          size="xs"
                          variant="light"
                          color="accent"
                          style={{ fontSize: fontSizesPx["2xs"], fontWeight: 500, padding: "0 5px", flexShrink: 0, ...labelStyle }}
                        >
                          {tBadges("demo")}
                        </Badge>
                      )}

                    </Box>
                  );

                  const linked = isDisabled ? (
                    <Box key={item.href}>{row}</Box>
                  ) : (
                    <Link
                      key={item.href}
                      href={href}
                      data-nav-segment={itemSegment}
                      onClick={(e) => {
                        if (isModifiedNavClick(e)) return;
                        setOptimisticSegment(itemSegment);
                        beginPageTransition(href);
                      }}
                      style={{ textDecoration: "none", display: "block", color: "inherit", position: "relative", zIndex: 1 }}
                    >
                      {row}
                    </Link>
                  );

                  return collapsed ? (
                    <Tooltip
                      key={item.href}
                      label={item.disabled ? t("itemSoon", { label: t(`items.${item.labelKey}`) }) : t(`items.${item.labelKey}`)}
                      position="right"
                      withArrow
                    >
                      {linked}
                    </Tooltip>
                  ) : linked;
                })}
              </Box>
            );
          })}
        </Box>

        {/* Bottom actions */}
        <Box style={{ borderTop: `1px solid ${colors.border}`, padding: spacingPx[3], flexShrink: 0 }}>
          <NotificationsBell variant="sidebar" collapsed={collapsed} />

          {/* What's new */}
          {(() => {
            const inner = (
              <UnstyledButton
                component={Link}
                href="/whats-new"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: spacingPx[3],
                  padding: spacingPx[3],
                  width: "100%",
                  borderRadius: 6,
                  background: "transparent",
                  color: colors.textSecondary,
                  transition: "background 150ms",
                  marginBottom: spacingPx[1],
                  textDecoration: "none",
                }}
                className="hover:bg-[var(--color-bg-muted)] transition-colors"
              >
                <IconSparkles size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
                <Text fw={500} style={{ fontSize: fontSizesPx.lg, ...labelStyle }}>{t("whatsNew")}</Text>
              </UnstyledButton>
            );
            return collapsed ? <Tooltip label={t("whatsNew")} position="right" withArrow>{inner}</Tooltip> : inner;
          })()}

          {/* Feedback */}
          {(() => {
            const inner = (
              <UnstyledButton
                onClick={openFeedback}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: spacingPx[3],
                  padding: spacingPx[3],
                  width: "100%",
                  borderRadius: 6,
                  background: "transparent",
                  color: colors.textSecondary,
                  transition: "background 150ms",
                  marginBottom: spacingPx[1],
                }}
                className="hover:bg-[var(--color-bg-muted)] transition-colors"
              >
                <IconSpeakerphone size={18} style={{ opacity: 0.7, flexShrink: 0 }} />
                <Text fw={500} style={{ fontSize: fontSizesPx.lg, ...labelStyle }}>{t("feedback")}</Text>
              </UnstyledButton>
            );
            return collapsed ? <Tooltip label={t("feedback")} position="right" withArrow>{inner}</Tooltip> : inner;
          })()}


          {/* User Profile Card with Menu */}
          <Menu position="right-start" offset={8} withArrow>
            <Menu.Target>
              <Box>
                {authData?.user && (
                  <UnstyledButton
                    data-testid="account-menu"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: spacingPx[3],
                      padding: spacingPx[2],
                      borderRadius: 8,
                      background: "var(--color-bg-elevated)",
                      border: "1px solid var(--color-border)",
                      width: "100%",
                      cursor: "pointer",
                      transition: "background 150ms",
                      marginBottom: spacingPx[4],
                    }}
                    className="hover:bg-[var(--color-bg-hover)] transition-colors"
                  >
                    {/* Avatar, with the Inbox count while the menu is closed */}
                    <Indicator
                      label={inboxBadge}
                      disabled={!showInboxBadge}
                      size={16}
                      color="accent"
                      offset={3}
                      data-testid="account-inbox-count"
                      style={{ flexShrink: 0 }}
                    >
                      <Box
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 9999,
                          border: "1px solid var(--color-accent)",
                          background: "var(--color-accent-light)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text fw={600} size="sm" c="var(--color-accent)">
                          {authData.user.email?.[0]?.toUpperCase() ?? "U"}
                        </Text>
                      </Box>
                    </Indicator>

                    {/* User info - only show when not collapsed */}
                    {!collapsed && (
                      <Box style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
                        <Text
                          size="xs"
                          fw={500}
                          c="var(--color-text-primary)"
                          style={{ 
                            lineHeight: 1.3,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {authData.user.email}
                        </Text>
                        <Text
                          size="10px"
                          c="var(--color-text-muted)"
                          style={{ 
                            lineHeight: 1.5,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {isAdmin ? "Admin Account" : "User Account"}
                        </Text>
                      </Box>
                    )}
                  </UnstyledButton>
                )}
              </Box>
            </Menu.Target>

            <Menu.Dropdown>
              {/* Inbox menu item: for the readers the Inbox page admits */}
              {reviewAccess.any && (
                <Menu.Item
                  component={Link}
                  href={NAV_ROUTES.inbox}
                  data-testid="nav-inbox"
                  leftSection={<IconInbox size={16} />}
                  rightSection={
                    showInboxBadge ? (
                      <Badge size="xs" variant="filled" color="accent" circle data-testid="nav-badge-inbox" style={{ fontSize: fontSizesPx["2xs"] }}>
                        {inboxBadge}
                      </Badge>
                    ) : undefined
                  }
                >
                  {t("items.inbox")}
                </Menu.Item>
              )}

              {/* Admin menu item */}
              {isAdmin && (
                <Menu.Item
                  component={Link}
                  href="/admin"
                  leftSection={<IconShieldCog size={16} />}
                >
                  {t("admin")}
                </Menu.Item>
              )}

              {/* Settings menu item */}
              <Menu.Item
                component={Link}
                href="/profile"
                leftSection={<IconSettings size={16} />}
              >
                {t("settings")}
              </Menu.Item>

              <Menu.Divider />

              {/* Sign out menu item */}
              <Menu.Item
                onClick={handleLogout}
                leftSection={<IconDoorExit size={16} />}
                color="red"
              >
                {t("signOut")}
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Box>
      </Box>
      <FeedbackModal opened={feedbackOpen} onClose={closeFeedback} />
    </>
  );
}
