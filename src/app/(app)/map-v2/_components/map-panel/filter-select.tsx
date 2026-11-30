"use client";

import { useRef } from "react";
import { Combobox, UnstyledButton, useCombobox, VisuallyHidden } from "@mantine/core";
import { IconCheck, IconChevronDown, IconFilter, IconMinus, IconX } from "@tabler/icons-react";
import type { CategoryState } from "~/containers/map/filters/model";
import classes from "./filter-select.module.css";
import dropdownClasses from "./panel-dropdown.module.css";
import { panelDropdownProps } from "./panel-dropdown";

export type FilterOption = { value: string; label: string; state: CategoryState; indent: boolean };
export type FilterPillView = { value: string; label: string };

type FilterSelectProps = {
  label: string;
  placeholder: string;
  removeLabel: (name: string) => string;
  emptyLabel: string;
  selectedLabel: string;
  partlySelectedLabel: string;
  options: FilterOption[];
  pills: FilterPillView[];
  onToggle: (value: string) => void;
  onRemove: (value: string) => void;
  disabled?: boolean;
  describedBy?: string;
};

export function FilterSelect({
  label,
  placeholder,
  removeLabel,
  emptyLabel,
  selectedLabel,
  partlySelectedLabel,
  options,
  pills,
  onToggle,
  onRemove,
  disabled = false,
  describedBy,
}: FilterSelectProps) {
  const combobox = useCombobox({ onDropdownClose: () => combobox.resetSelectedOption() });
  const open = combobox.dropdownOpened;
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <Combobox store={combobox} onOptionSubmit={onToggle} {...panelDropdownProps}>
      <Combobox.DropdownTarget>
        <div
          className={classes.field}
          data-selected={pills.length > 0 || undefined}
          data-disabled={disabled || undefined}
          data-expanded={open || undefined}
          onClick={(event) => {
            // React bubbles option clicks from the portalled dropdown up to this field.
            if (disabled || !event.currentTarget.contains(event.target as Node)) return;
            combobox.toggleDropdown();
          }}
        >
          <IconFilter size={20} stroke={1.5} aria-hidden className={classes.icon} />
          {pills.map((pill) => (
            <span key={pill.value} className={classes.pill}>
              <span className={classes.pillLabel}>{pill.label}</span>
              <UnstyledButton
                className={classes.pillClear}
                aria-label={removeLabel(pill.label)}
                disabled={disabled}
                onClick={(event) => {
                  event.stopPropagation();
                  combobox.closeDropdown();
                  onRemove(pill.value);
                  triggerRef.current?.focus();
                }}
              >
                <IconX size={16} aria-hidden />
              </UnstyledButton>
            </span>
          ))}
          <Combobox.EventsTarget targetType="button" withExpandedAttribute>
            <UnstyledButton
              ref={triggerRef}
              className={classes.target}
              disabled={disabled}
              aria-label={pills.length > 0 ? label : undefined}
              aria-describedby={describedBy}
            >
              {pills.length === 0 && <span className={classes.placeholder}>{placeholder}</span>}
              <IconChevronDown size={16} aria-hidden className={classes.chevron} />
            </UnstyledButton>
          </Combobox.EventsTarget>
        </div>
      </Combobox.DropdownTarget>
      <Combobox.Dropdown className={dropdownClasses.dropdown}>
        <Combobox.Options className={dropdownClasses.options}>
          {options.map((option) => (
            <Combobox.Option
              key={option.value}
              value={option.value}
              data-indent={option.indent || undefined}
              className={`${dropdownClasses.option} ${option.indent ? classes.child : classes.parent}`}
            >
              <span className={classes.mark} aria-hidden>
                {option.state === "all" && <IconCheck size={16} />}
                {option.state === "some" && <IconMinus size={16} />}
              </span>
              {option.label}
              {option.state === "all" && <VisuallyHidden>{selectedLabel}</VisuallyHidden>}
              {option.state === "some" && <VisuallyHidden>{partlySelectedLabel}</VisuallyHidden>}
            </Combobox.Option>
          ))}
          {options.length === 0 && (
            <Combobox.Empty className={dropdownClasses.empty}>{emptyLabel}</Combobox.Empty>
          )}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
