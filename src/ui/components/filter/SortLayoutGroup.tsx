import React, { memo } from "react";
import { ActionIcon, Group, Tooltip } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import {
  IconArrowsSort,
  IconSortAscending,
  IconSortDescending,
  IconLayoutGrid,
  IconLayoutColumns,
  IconLayoutList,
} from "@tabler/icons-react";
import { useI18n } from "../../hooks/useI18n";
import type { FilterOptions } from "../../../types";
import { PortalSelect } from "../common/PortalSelect";

interface SortLayoutGroupProps {
  sortBy: "order" | "size" | "resolution";
  sortDirection: "asc" | "desc";
  layout: "grid" | "columns" | "list";
  onChange: (updates: Partial<FilterOptions>) => void;
  portalNode: HTMLDivElement | null;
  fullWidth?: boolean;
}

const SortLayoutGroupBase: React.FC<SortLayoutGroupProps> = ({
  sortBy,
  sortDirection,
  layout,
  onChange,
  portalNode,
  fullWidth,
}) => {
  const { t } = useI18n();
  const isNarrow = useMediaQuery("(max-width: 36em)");

  const layoutButton = (
    value: "grid" | "columns" | "list",
    label: string,
    icon: React.ReactNode,
  ) => (
    <Tooltip
      label={label}
      portalProps={{ target: portalNode || undefined }}
    >
      <ActionIcon
        variant={layout === value ? "filled" : "subtle"}
        color={layout === value ? "brand" : "gray"}
        size="sm"
        onClick={() => onChange({ layout: value })}
        aria-label={label}
        aria-pressed={layout === value}
      >
        {icon}
      </ActionIcon>
    </Tooltip>
  );

  return (
    <Group
      gap="xs"
      wrap="nowrap"
      justify={fullWidth ? "space-between" : "flex-end"}
      w={fullWidth ? "100%" : undefined}
    >
      <PortalSelect
        aria-label={t("sortBy")}
        data={[
          { value: "order", label: t("sortOrder") },
          { value: "size", label: t("sortSize") },
          { value: "resolution", label: t("sortResolution") },
        ]}
        value={sortBy}
        onChange={(val) =>
          onChange({
            sortBy: (val as "order" | "size" | "resolution") || "order",
          })
        }
        portalNode={portalNode}
        size="xs"
        variant="filled"
        leftSection={<IconArrowsSort size={14} />}
        w={fullWidth ? undefined : isNarrow ? 104 : 120}
        flex={fullWidth ? 1 : undefined}
      />

      <Tooltip
        label={sortDirection === "asc" ? t("sortAsc") : t("sortDesc")}
        portalProps={{ target: portalNode || undefined }}
      >
        <ActionIcon
          variant="default"
          size={30}
          onClick={() =>
            onChange({
              sortDirection: sortDirection === "asc" ? "desc" : "asc",
            })
          }
          aria-label={sortDirection === "asc" ? t("sortAsc") : t("sortDesc")}
        >
          {sortDirection === "asc" ? (
            <IconSortAscending size={15} />
          ) : (
            <IconSortDescending size={15} />
          )}
        </ActionIcon>
      </Tooltip>

      <Group
        gap={2}
        p={2}
        bg="dark.9"
        style={{
          borderRadius: "var(--mantine-radius-md)",
          border: "1px solid var(--mantine-color-dark-5)",
        }}
      >
        {layoutButton("grid", t("layoutGrid"), <IconLayoutGrid size={14} />)}
        {layoutButton(
          "columns",
          t("layoutColumns"),
          <IconLayoutColumns size={14} />,
        )}
        {layoutButton("list", t("layoutList"), <IconLayoutList size={14} />)}
      </Group>
    </Group>
  );
};

export const SortLayoutGroup = memo(SortLayoutGroupBase);
export default SortLayoutGroup;
