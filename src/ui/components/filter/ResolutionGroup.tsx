import React, { memo } from "react";
import { Button, Group, NumberInput, Text, Tooltip } from "@mantine/core";
import { useI18n } from "../../hooks/useI18n";
import type { FilterOptions } from "../../../types";

interface ResolutionGroupProps {
  minWidth: number;
  minHeight: number;
  resolutionMode: "or" | "and";
  onChange: (updates: Partial<FilterOptions>) => void;
  portalNode: HTMLDivElement | null;
}

const ResolutionGroupBase: React.FC<ResolutionGroupProps> = ({
  minWidth,
  minHeight,
  resolutionMode,
  onChange,
  portalNode,
}) => {
  const { t } = useI18n();
  const modeLabel = `${t("resModeOr")}/${t("resModeAnd")}`;

  return (
    <Group gap={6} wrap="nowrap" align="center">
      <Text size="xs" c="dimmed" aria-hidden="true">
        ≥
      </Text>
      <NumberInput
        aria-label={t("labelMinWidth")}
        value={minWidth}
        placeholder="W"
        onChange={(val) => onChange({ minWidth: Number(val) || 0 })}
        size="xs"
        w={62}
        min={0}
        max={9999}
        allowNegative={false}
        hideControls
        variant="filled"
        styles={{ input: { textAlign: "center" } }}
      />

      <Text size="xs" c="dimmed" aria-hidden="true">
        ×
      </Text>

      <NumberInput
        aria-label={t("labelMinHeight")}
        value={minHeight}
        placeholder="H"
        onChange={(val) => onChange({ minHeight: Number(val) || 0 })}
        size="xs"
        w={62}
        min={0}
        max={9999}
        allowNegative={false}
        hideControls
        variant="filled"
        styles={{ input: { textAlign: "center" } }}
      />

      <Text size="xs" c="dimmed" aria-hidden="true">
        px
      </Text>

      <Tooltip
        label={`${
          resolutionMode === "or" ? t("resModeOr") : t("resModeAnd")
        }: ${
          resolutionMode === "or" ? t("resModeOrDesc") : t("resModeAndDesc")
        }`}
        portalProps={{ target: portalNode || undefined }}
      >
        <Button
          onClick={() =>
            onChange({
              resolutionMode: resolutionMode === "or" ? "and" : "or",
            })
          }
          aria-label={modeLabel}
          size="xs"
          variant="default"
          h={30}
          w={44}
          px={0}
        >
          <Text
            size="10px"
            fw={800}
            c={resolutionMode === "or" ? "brand.4" : "teal.4"}
            style={{ letterSpacing: 0.4 }}
          >
            {resolutionMode.toUpperCase()}
          </Text>
        </Button>
      </Tooltip>
    </Group>
  );
};

export const ResolutionGroup = memo(ResolutionGroupBase);
export default ResolutionGroup;
