import React from "react";
import {
  Autocomplete,
  Badge,
  Box,
  Button,
  CloseButton,
  Group,
  Popover,
  Stack,
  Text,
} from "@mantine/core";
import { useDebouncedValue, useMediaQuery } from "@mantine/hooks";
import { IconFilter, IconSearchOff } from "@tabler/icons-react";
import type { AspectRatioType, FilterOptions } from "../../types";
import { useI18n } from "../hooks/useI18n";
import { SearchGroup } from "./filter/SearchGroup";
import { TypeFilterGroup } from "./filter/TypeFilterGroup";
import { ResolutionGroup } from "./filter/ResolutionGroup";
import SortLayoutGroup from "./filter/SortLayoutGroup";
import { PortalSelect } from "./common/PortalSelect";

interface FilterBarProps {
  options: FilterOptions;
  onChange: (options: FilterOptions) => void;
  portalNode: HTMLDivElement | null;
}

const FilterBar: React.FC<FilterBarProps> = ({
  options,
  onChange,
  portalNode,
}) => {
  const { t } = useI18n();
  const isNarrow = useMediaQuery("(max-width: 36em)");
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [search, setSearch] = React.useState(options.searchQuery);
  const [exclude, setExclude] = React.useState(options.excludeKeywords);

  const latestOptionsRef = React.useRef(options);
  React.useLayoutEffect(() => {
    latestOptionsRef.current = options;
  }, [options]);

  const [debouncedSearch] = useDebouncedValue(search, 300);
  const [debouncedExclude] = useDebouncedValue(exclude, 300);

  React.useEffect(() => {
    if (debouncedSearch === search && debouncedSearch !== options.searchQuery) {
      onChange({ ...latestOptionsRef.current, searchQuery: debouncedSearch });
    }
  }, [debouncedSearch, search, options.searchQuery, onChange]);

  React.useEffect(() => {
    if (
      debouncedExclude === exclude &&
      debouncedExclude !== options.excludeKeywords
    ) {
      onChange({
        ...latestOptionsRef.current,
        excludeKeywords: debouncedExclude,
      });
    }
  }, [debouncedExclude, exclude, options.excludeKeywords, onChange]);

  React.useEffect(() => {
    setSearch(options.searchQuery);
  }, [options.searchQuery]);

  React.useEffect(() => {
    setExclude(options.excludeKeywords);
  }, [options.excludeKeywords]);

  const handleUpdate = (updates: Partial<FilterOptions>) => {
    onChange({ ...latestOptionsRef.current, ...updates });
  };

  const activeFilterCount =
    options.allowedFormats.length +
    options.excludeFormats.length +
    (options.aspectRatio !== "all" ? 1 : 0) +
    (isNarrow && (options.minWidth !== 200 || options.minHeight !== 200)
      ? 1
      : 0);

  const excludeInput = (
    <Autocomplete
      flex={1}
      miw={0}
      size="xs"
      variant="filled"
      placeholder={t("filterExclude")}
      leftSection={
        <IconSearchOff size={14} color="var(--mantine-color-red-5)" />
      }
      data={["ads", "pixel", "spacer", "tracking", "spinner"]}
      value={exclude}
      onChange={setExclude}
      rightSectionPointerEvents="all"
      rightSection={
        <CloseButton
          aria-label={t("labelClearExclude")}
          onClick={() => {
            setExclude("");
            handleUpdate({ excludeKeywords: "" });
          }}
          style={{ display: exclude ? undefined : "none" }}
          size="sm"
        />
      }
    />
  );

  return (
    <Box
      p="sm"
      bg="dark.8"
      style={{
        borderBottom: "1px solid var(--mantine-color-dark-5)",
        zIndex: 10,
        flexShrink: 0,
      }}
    >
      <Group gap="xs" wrap="nowrap" align="center">
        <Box flex={1} miw={0} maw={isNarrow ? undefined : 380}>
          <SearchGroup
            searchQuery={search}
            onSearchChange={setSearch}
            onClearSearch={() => {
              setSearch("");
              handleUpdate({ searchQuery: "" });
            }}
          />
        </Box>

        {!isNarrow && (
          <Box flex={1} miw={0} maw={320}>
            {excludeInput}
          </Box>
        )}

        <Popover
          opened={filterOpen}
          onChange={setFilterOpen}
          position="bottom-end"
          width={300}
          shadow="lg"
          radius="md"
          withinPortal
          portalProps={{ target: portalNode || undefined }}
        >
          <Popover.Target>
            <Button
              variant={activeFilterCount > 0 ? "light" : "default"}
              size="xs"
              h={34}
              px={10}
              ml="auto"
              onClick={() => setFilterOpen((o) => !o)}
              aria-expanded={filterOpen}
              aria-label={t("filterMore")}
              leftSection={<IconFilter size={15} />}
              rightSection={
                activeFilterCount > 0 ? (
                  <Badge
                    size="xs"
                    circle
                    variant="filled"
                    color="brand"
                    style={{ width: 18, height: 18, padding: 0 }}
                  >
                    {activeFilterCount}
                  </Badge>
                ) : undefined
              }
              styles={{ section: { marginInlineEnd: 6 } }}
            >
              {t("filterMore")}
            </Button>
          </Popover.Target>

          <Popover.Dropdown
            p="md"
            bg="dark.6"
            style={{ border: "1px solid var(--mantine-color-dark-4)" }}
          >
            <Stack gap="md">
              <Box>
                <Text size="xs" fw={600} c="dimmed" mb={6}>
                  {t("filterLayout")}
                </Text>
                <PortalSelect
                  aria-label={t("filterLayout")}
                  data={[
                    { value: "all", label: t("layoutAny") },
                    { value: "square", label: t("layoutSquare") },
                    { value: "landscape", label: t("layoutWide") },
                    { value: "portrait", label: t("layoutTall") },
                  ]}
                  value={options.aspectRatio}
                  onChange={(val) =>
                    handleUpdate({
                      aspectRatio: (val as AspectRatioType) || "all",
                    })
                  }
                  portalNode={portalNode}
                  size="xs"
                  variant="filled"
                  w="100%"
                />
              </Box>

              <TypeFilterGroup
                allowedFormats={options.allowedFormats}
                excludeFormats={options.excludeFormats}
                onChange={handleUpdate}
                portalNode={portalNode}
              />

              {isNarrow && (
                <>
                  <Box>
                    <Text size="xs" fw={600} c="dimmed" mb={6}>
                      {t("filterMinWidth")} / {t("filterMinHeight")}
                    </Text>
                    <ResolutionGroup
                      minWidth={options.minWidth}
                      minHeight={options.minHeight}
                      resolutionMode={options.resolutionMode}
                      onChange={handleUpdate}
                      portalNode={portalNode}
                    />
                  </Box>
                  <Box>{excludeInput}</Box>
                </>
              )}
            </Stack>
          </Popover.Dropdown>
        </Popover>
      </Group>

      <Group justify="space-between" align="center" wrap="nowrap" gap="sm" mt="xs">
        {isNarrow ? (
          <Box />
        ) : (
          <ResolutionGroup
            minWidth={options.minWidth}
            minHeight={options.minHeight}
            resolutionMode={options.resolutionMode}
            onChange={handleUpdate}
            portalNode={portalNode}
          />
        )}

        <SortLayoutGroup
          sortBy={options.sortBy}
          sortDirection={options.sortDirection}
          layout={options.layout}
          onChange={handleUpdate}
          portalNode={portalNode}
          fullWidth={isNarrow}
        />
      </Group>
    </Box>
  );
};

export default FilterBar;
