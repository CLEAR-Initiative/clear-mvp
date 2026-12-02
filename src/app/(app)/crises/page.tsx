"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Box, Group, Stack, Text } from "@mantine/core";
import { IconLayersIntersect } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { mapSeverity, severityColor } from "~/lib/types/graphql";
import { resolveCrisisLocationName } from "~/lib/location";
import { CardSection, PageHeader } from "~/components/ui";
import { SeverityBadge } from "~/components/ui/severity-badge";
import { InsightsCrisisListSkeleton } from "~/components/ui/insights-page-skeleton";

/**
 * Every crisis the reader can see, newest first (Ticket #1810). Until the
 * crisis redesign (#1665) this is the one place to find a crisis again after
 * creating it. Behind the `crisis` flag (see ./layout.tsx and the nav).
 */
export default function CrisesPage() {
  const t = useTranslations("crises");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const crisesQuery = api.crises.list.useQuery();

  const crises = useMemo(
    () =>
      [...(crisesQuery.data ?? [])].sort(
        (a, b) => (b.createdAt ? Date.parse(b.createdAt) : 0) - (a.createdAt ? Date.parse(a.createdAt) : 0),
      ),
    [crisesQuery.data],
  );

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        breadcrumbs={["CLEAR", t("title")]}
        loading={crisesQuery.isFetching}
      />
      <Box p={{ base: 16, sm: 24 }}>
        <CardSection title={t("listTitle", { count: crises.length })} noPadding>
          {crisesQuery.isLoading && <InsightsCrisisListSkeleton />}

          {crisesQuery.isError && (
            <Box p={32} style={{ textAlign: "center" }}>
              <Text size="sm" c="var(--color-critical)">
                {t("loadError")}
              </Text>
            </Box>
          )}

          {!crisesQuery.isLoading && !crisesQuery.isError && crises.length === 0 && (
            <Box p={32} style={{ textAlign: "center" }}>
              <Text size="sm" c="var(--color-text-muted)">
                {t("empty")}
              </Text>
            </Box>
          )}

          {crises.map((crisis) => {
            const sev = mapSeverity(crisis.severity);
            const locationName = resolveCrisisLocationName(crisis);
            const eventCount = crisis.events?.length ?? 0;
            return (
              <Link
                key={crisis.id}
                href={`/crisis/${crisis.id}?from=crises`}
                data-testid={`crisis-row-${crisis.id}`}
                style={{ textDecoration: "none", color: "inherit", display: "block" }}
              >
                <Box
                  px={16}
                  py={16}
                  className="hover:bg-[var(--color-bg-muted)]"
                  style={{
                    borderBottom: "1px solid var(--color-border)",
                    display: "flex",
                    gap: 14,
                    transition: "background 120ms ease-out",
                  }}
                >
                  <Box
                    style={{
                      width: 12,
                      height: 12,
                      background: severityColor(crisis.severity),
                      flexShrink: 0,
                      marginTop: 4,
                    }}
                  />
                  <Stack gap={6} style={{ flex: 1, minWidth: 0 }}>
                    <Group justify="space-between" gap={12} align="flex-start" wrap="nowrap">
                      <Text fw={700} size="sm" c="var(--color-text-primary)">
                        {crisis.title ?? t("untitled")}
                      </Text>
                      <SeverityBadge severity={sev} label={tCommon(`severities.${sev}`)} />
                    </Group>
                    {locationName && (
                      <Text size="xs" c="var(--color-text-muted)">
                        {locationName}
                      </Text>
                    )}
                    <Group gap={16} align="center" wrap="wrap">
                      <Group gap={6} align="center">
                        <IconLayersIntersect size={13} color="var(--color-text-muted)" />
                        <Text size="xs" c="var(--color-text-muted)" fw={500}>
                          {t("eventCount", { count: eventCount })}
                        </Text>
                      </Group>
                      {crisis.createdAt && (
                        <Text size="xs" c="var(--color-text-muted)" fw={500}>
                          {t("created", { date: format.dateTime(new Date(crisis.createdAt), "short") })}
                        </Text>
                      )}
                    </Group>
                  </Stack>
                </Box>
              </Link>
            );
          })}
        </CardSection>
      </Box>
    </>
  );
}
