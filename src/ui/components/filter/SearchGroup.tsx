import React, { useRef, memo } from "react";
import { Autocomplete, CloseButton } from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import { useI18n } from "../../hooks/useI18n";

interface SearchGroupProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onClearSearch: () => void;
}

const SearchGroupBase: React.FC<SearchGroupProps> = ({
  searchQuery,
  onSearchChange,
  onClearSearch,
}) => {
  const { t } = useI18n();
  const searchRef = useRef<HTMLInputElement>(null);

  return (
    <Autocomplete
      flex={1}
      miw={0}
      ref={searchRef}
      size="xs"
      placeholder={t("filterSearch")}
      leftSection={
        <IconSearch size={14} color="var(--mantine-color-dark-1)" />
      }
      data={["avatar", "background", "banner", "logo", "wallpaper"]}
      value={searchQuery}
      onChange={onSearchChange}
      onOptionSubmit={() => searchRef.current?.focus()}
      rightSectionPointerEvents="all"
      rightSection={
        <CloseButton
          aria-label={t("labelClearSearch")}
          onClick={onClearSearch}
          style={{ display: searchQuery ? undefined : "none" }}
          size="sm"
        />
      }
    />
  );
};

export const SearchGroup = memo(SearchGroupBase);
export default SearchGroup;
