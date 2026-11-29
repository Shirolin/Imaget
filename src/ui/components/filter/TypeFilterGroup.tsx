import React, { memo } from "react";
import { Group, Stack, Text } from "@mantine/core";
import { IconPhoto, IconPhotoOff } from "@tabler/icons-react";
import { useI18n } from "../../hooks/useI18n";
import type { ImageFormat, FilterOptions } from "../../../types";
import { PortalMultiSelect } from "../common/PortalSelect";

interface TypeFilterGroupProps {
  allowedFormats: ImageFormat[];
  excludeFormats: ImageFormat[];
  onChange: (updates: Partial<FilterOptions>) => void;
  portalNode: HTMLDivElement | null;
}

const formats: ImageFormat[] = [
  "PNG",
  "JPG",
  "WEBP",
  "SVG",
  "GIF",
  "AVIF",
  "BMP",
  "ICO",
  "TIFF",
  "HEIC",
  "HEIF",
  "DPG",
];

const TypeFilterGroupBase: React.FC<TypeFilterGroupProps> = ({
  allowedFormats,
  excludeFormats,
  onChange,
  portalNode,
}) => {
  const { t } = useI18n();
  interface FormatPillProps {
    value: string;
    onRemove: () => void;
  }

  const renderFormatPill = (
    values: ImageFormat[],
    { value }: FormatPillProps,
  ) => {
    if (values[0] !== value) return null;
    return (
      <Group gap={4} wrap="nowrap" align="center">
        <Text size="xs" fw={600} c="brand.4">
          {value}
        </Text>
        {values.length > 1 && (
          <Text size="10px" fw={800} c="dimmed">
            +{values.length - 1}
          </Text>
        )}
      </Group>
    );
  };

  const inputStyles = {
    input: {
      height: "32px",
      minHeight: "32px",
      paddingLeft: "30px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap" as const,
    },
    pillsList: {
      flexWrap: "nowrap" as const,
      maxHeight: "24px",
      overflow: "hidden",
    },
    pill: { height: "20px", maxWidth: "60px" },
  };

  const sharedProps = {
    w: "100%",
    size: "xs" as const,
    variant: "filled" as const,
    styles: inputStyles,
  };

  return (
    <Stack gap="md">
      <Stack gap={6}>
        <Text size="xs" fw={600} c="dimmed">
          {t("filterType")}
        </Text>
        <PortalMultiSelect
          {...sharedProps}
          placeholder={
            allowedFormats.length ? undefined : t("selectPlaceholder")
          }
          leftSection={
            <IconPhoto size={14} color="var(--mantine-color-brand-4)" />
          }
          data={formats}
          value={allowedFormats}
          onChange={(val) =>
            onChange({ allowedFormats: val as ImageFormat[] })
          }
          clearable
          portalNode={portalNode}
          renderPill={(props: FormatPillProps) =>
            renderFormatPill(allowedFormats, props)
          }
        />
      </Stack>

      <Stack gap={6}>
        <Text size="xs" fw={600} c="dimmed">
          {t("filterExcludeType")}
        </Text>
        <PortalMultiSelect
          {...sharedProps}
          placeholder={
            excludeFormats.length ? undefined : t("selectPlaceholder")
          }
          leftSection={
            <IconPhotoOff size={14} color="var(--mantine-color-red-5)" />
          }
          data={formats}
          value={excludeFormats}
          onChange={(val) =>
            onChange({ excludeFormats: val as ImageFormat[] })
          }
          clearable
          portalNode={portalNode}
          renderPill={(props: FormatPillProps) =>
            renderFormatPill(excludeFormats, props)
          }
        />
      </Stack>
    </Stack>
  );
};

export const TypeFilterGroup = memo(TypeFilterGroupBase);
export default TypeFilterGroup;
