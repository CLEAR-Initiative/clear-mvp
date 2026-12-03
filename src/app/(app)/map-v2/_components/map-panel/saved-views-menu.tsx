"use client";

import { useState, type KeyboardEvent } from "react";
import { Popover, TextInput, Tooltip, UnstyledButton } from "@mantine/core";
import { IconBookmark, IconBookmarkFilled, IconCheck, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useMapPlace } from "~/containers/map/hooks/use-map-place";
import { isSameSavedView } from "~/containers/map/saved-views/query";
import { useCurrentSavedViewQuery } from "~/containers/map/saved-views/use-current-saved-view-query";
import { InvalidNameError, useSavedViews } from "~/containers/map/saved-views/use-saved-views";
import { reportHandledError } from "~/lib/report-handled-error";
import { api } from "~/trpc/react";
import classes from "./saved-views-menu.module.css";

type Editing = { kind: "new" } | { kind: "rename"; id: string };
type ErrorKey = "nameInvalid" | "saveFailed";

const FEATURE = "map-v2-saved-views";

export function SavedViewsMenu() {
  const t = useTranslations("mapV2.savedViews");
  const router = useRouter();
  const me = api.auth.me.useQuery();
  const { views, save, rename, remove } = useSavedViews(me.data?.user?.id);
  const current = useCurrentSavedViewQuery();
  const { place } = useMapPlace();

  const [opened, setOpened] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);

  const ready = Boolean(me.data?.user?.id) && current !== null;
  const matches = (query: string) => current !== null && isSameSavedView(query, current);
  const matched = views.some((view) => matches(view.query));

  const reset = () => {
    setEditing(null);
    setConfirming(null);
    setError(null);
  };

  const startEditing = (next: Editing, name: string) => {
    reset();
    setEditing(next);
    setDraft(name);
  };

  const fail = (cause: unknown, stage: "save" | "rename" | "delete") => {
    if (cause instanceof InvalidNameError) {
      setError("nameInvalid");
      return;
    }
    reportHandledError(cause, { feature: FEATURE, stage });
    setError("saveFailed");
  };

  const submit = async () => {
    if (!editing) return;
    try {
      if (editing.kind === "new") {
        if (current === null) return;
        await save(draft, current);
      } else await rename(editing.id, draft);
      reset();
    } catch (cause) {
      fail(cause, editing.kind === "new" ? "save" : "rename");
    }
  };

  const confirmDelete = async (id: string) => {
    try {
      await remove(id);
      reset();
    } catch (cause) {
      fail(cause, "delete");
    }
  };

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void submit();
    } else if (event.key === "Escape") {
      event.stopPropagation();
      reset();
    }
  };

  const nameInput = (
    <TextInput
      autoFocus
      value={draft}
      onChange={(event) => {
        setDraft(event.currentTarget.value);
        setError(null);
      }}
      onKeyDown={onInputKeyDown}
      aria-label={t("nameLabel")}
      error={error ? t(error) : undefined}
      classNames={{ root: classes.inputRoot, input: classes.input, error: classes.error }}
    />
  );

  const defaultName = place.kind === "global" ? t("defaultName") : place.name;
  const Icon = matched ? IconBookmarkFilled : IconBookmark;

  return (
    <Popover
      opened={opened}
      onChange={(next) => {
        setOpened(next);
        if (!next) reset();
      }}
      position="bottom-end"
      offset={10}
      width={248}
      closeOnEscape={editing === null && confirming === null}
      trapFocus
      returnFocus
    >
      <Popover.Target>
        <UnstyledButton
          className={classes.trigger}
          onClick={() => setOpened((open) => !open)}
          disabled={!ready}
          aria-label={t("button")}
          title={t("button")}
          aria-expanded={opened}
          data-saved={matched || undefined}
          data-open={opened || undefined}
        >
          <Icon size={16} aria-hidden />
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown className={classes.dropdown}>
        {views.length === 0 && editing?.kind !== "new" && <p className={classes.empty}>{t("empty")}</p>}
        {views.length > 0 && (
          <ul className={classes.list}>
            {views.map((view) => {
              const checked = matches(view.query);
              if (editing?.kind === "rename" && editing.id === view.id) {
                return (
                  <li key={view.id} className={classes.editRow}>
                    {nameInput}
                  </li>
                );
              }
              if (confirming === view.id) {
                return (
                  <li key={view.id} className={classes.confirmRow}>
                    <span className={classes.confirmText}>{t("confirmDelete", { name: view.name })}</span>
                    <span className={classes.confirmActions}>
                      <UnstyledButton className={classes.danger} onClick={() => void confirmDelete(view.id)}>
                        {t("delete")}
                      </UnstyledButton>
                      <UnstyledButton className={classes.textButton} onClick={reset}>
                        {t("cancel")}
                      </UnstyledButton>
                    </span>
                    {error && <span className={classes.error}>{t(error)}</span>}
                  </li>
                );
              }
              return (
                <li
                  key={view.id}
                  className={classes.row}
                  data-saved-view-row
                  data-checked={checked || undefined}
                >
                  <UnstyledButton
                    className={classes.open}
                    onClick={() => {
                      setOpened(false);
                      reset();
                      router.push(`/map-v2?${view.query}`);
                    }}
                  >
                    {checked && <IconCheck size={16} aria-hidden />}
                    <span className={classes.name}>{view.name}</span>
                  </UnstyledButton>
                  <span className={classes.actions}>
                    <UnstyledButton
                      className={classes.action}
                      onClick={() => startEditing({ kind: "rename", id: view.id }, view.name)}
                      aria-label={t("rename")}
                      title={t("rename")}
                    >
                      <IconPencil size={16} aria-hidden />
                    </UnstyledButton>
                    <UnstyledButton
                      className={classes.action}
                      onClick={() => {
                        reset();
                        setConfirming(view.id);
                      }}
                      aria-label={t("delete")}
                      title={t("delete")}
                    >
                      <IconTrash size={16} aria-hidden />
                    </UnstyledButton>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <div className={classes.footer}>
          {editing?.kind === "new" ? (
            nameInput
          ) : (
            <Tooltip label={t("alreadySaved")} disabled={!matched} withinPortal={false}>
              <span className={classes.saveWrap}>
                <UnstyledButton
                  className={classes.save}
                  disabled={matched}
                  onClick={() => startEditing({ kind: "new" }, defaultName)}
                >
                  <span>{t("saveCurrent")}</span>
                  <IconPlus size={16} aria-hidden />
                </UnstyledButton>
              </span>
            </Tooltip>
          )}
        </div>
      </Popover.Dropdown>
    </Popover>
  );
}
