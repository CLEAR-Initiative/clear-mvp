"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Anchor, Box, Card, Image, Loader, Stack, Text, Title } from "@mantine/core";
import { useFormatter, useTranslations } from "next-intl";
import { PageHeader } from "~/components/ui/page-header";
import { reportHandledError } from "~/lib/report-handled-error";
import { api } from "~/trpc/react";
import type { CycleUpdate } from "~/server/whats-new/cycle-updates";

/** Cycle dates are calendar days ("2026-11-14"); read them as UTC so no time zone shifts the day. */
function day(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

function CycleUpdateCard({ update }: { update: CycleUpdate }) {
  const t = useTranslations("whatsNew");
  const format = useFormatter();
  const dateOptions = { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" } as const;
  const dates = update.startsOn
    ? format.dateTimeRange(day(update.startsOn), day(update.endsOn), dateOptions)
    : format.dateTime(day(update.endsOn), dateOptions);

  return (
    <Card component="article" withBorder radius="md" p={24} bg="var(--color-bg-white)">
      <Title order={2} fz={20} fw={700} c="var(--color-text-primary)">
        {update.title}
      </Title>
      <Text size="sm" c="var(--color-text-muted)" mb={update.intro ? 12 : 16}>
        {dates}
      </Text>
      {update.intro && (
        <Text c="var(--color-text-secondary)" mb={16} style={{ whiteSpace: "pre-line" }}>
          {update.intro}
        </Text>
      )}
      <Stack component="ul" gap={20} m={0} p={0} style={{ listStyle: "none" }}>
        {update.items.map((item) => (
          <Box component="li" key={item.key}>
            <Text fw={600} c="var(--color-text-primary)">
              {item.title}
            </Text>
            {item.body && (
              <Text size="sm" c="var(--color-text-secondary)" mt={4} style={{ whiteSpace: "pre-line" }}>
                {item.body}
              </Text>
            )}
            {item.href && (
              <Anchor component={Link} href={item.href} size="sm" mt={4} display="inline-block">
                {t("openInApp")}
              </Anchor>
            )}
            {item.image && (
              <Image src={item.image.url} alt={item.image.alt} radius="sm" mt={12} maw={720} />
            )}
          </Box>
        ))}
      </Stack>
    </Card>
  );
}

export default function WhatsNewPage() {
  const t = useTranslations("whatsNew");
  const { data, isLoading, error } = api.whatsNew.list.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (error) reportHandledError(error, { feature: "whats-new", stage: "list" });
  }, [error]);

  return (
    <Box>
      <PageHeader title={t("title")} loading={isLoading} />
      <Box p={24} maw={880}>
        <Text c="var(--color-text-secondary)" mb={24}>
          {t("subtitle")}
        </Text>
        {isLoading ? (
          <Loader size="sm" />
        ) : error ? (
          <Text c="var(--color-text-secondary)">{t("error")}</Text>
        ) : !data || data.length === 0 ? (
          <Text c="var(--color-text-secondary)">{t("empty")}</Text>
        ) : (
          <Stack gap={24}>
            {data.map((update) => (
              <CycleUpdateCard key={update.id} update={update} />
            ))}
          </Stack>
        )}
      </Box>
    </Box>
  );
}
