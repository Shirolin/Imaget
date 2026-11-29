import React, { memo } from "react";
import { Group, Button, Text, ActionIcon, Box, Flex } from "@mantine/core";
import {
  IconDownload,
  IconArchive,
  IconSelectAll,
  IconMinus,
  IconPhoto,
  IconFilter,
  IconCircleCheck,
} from "@tabler/icons-react";
import { PortalTooltip } from "./common/PortalTooltip";
import { useI18n } from "../hooks/useI18n";

interface FooterProps {
  selectedCount: number;
  filteredCount: number;
  totalCount: number;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onDownload: () => void;
  onZip: () => void;
  loading?: boolean;
  portalNode: HTMLDivElement | null;
}

const buttonLabelStyles = {
  label: {
    overflow: "visible",
    whiteSpace: "normal" as const,
    textAlign: "center" as const,
    lineHeight: 1.15,
  },
};

const FooterBase: React.FC<FooterProps> = ({
  selectedCount,
  filteredCount,
  totalCount,
  onSelectAll,
  onDeselectAll,
  onDownload,
  onZip,
  loading,
  portalNode,
}) => {
  const { t } = useI18n();

  return (
    <Box
      px="md"
      py="sm"
      bg="dark.8"
      style={{
        borderTop: "1px solid var(--mantine-color-dark-5)",
        flexShrink: 0,
      }}
    >
      <Group justify="space-between" gap="sm" wrap="wrap">
        <Group
          gap="sm"
          flex={{ base: "1 0 100%", sm: "1" }}
          justify="space-between"
          wrap="nowrap"
        >
          <Group
            gap={0}
            px={10}
            py={5}
            bg="dark.6"
            wrap="nowrap"
            style={{
              borderRadius: "var(--mantine-radius-md)",
              border: "1px solid var(--mantine-color-dark-5)",
            }}
          >
            <PortalTooltip
              label={t("statSelected")}
              portalNode={portalNode}
              openDelay={300}
            >
              <Group
                gap={5}
                pr={10}
                c={selectedCount > 0 ? "brand.4" : "dimmed"}
                aria-label={`${t("statSelected")}: ${selectedCount}`}
              >
                <IconCircleCheck size={14} aria-hidden="true" />
                <Text
                  size="xs"
                  fw={600}
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {selectedCount}
                </Text>
              </Group>
            </PortalTooltip>

            <Box w={1} h={12} bg="dark.4" aria-hidden="true" />

            <PortalTooltip
              label={t("statFilter")}
              portalNode={portalNode}
              openDelay={300}
            >
              <Group
                gap={5}
                px={10}
                c="gray.2"
                aria-label={`${t("statFilter")}: ${filteredCount}`}
              >
                <IconFilter size={14} aria-hidden="true" />
                <Text
                  size="xs"
                  fw={600}
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {filteredCount}
                </Text>
              </Group>
            </PortalTooltip>

            <Box w={1} h={12} bg="dark.4" aria-hidden="true" />

            <PortalTooltip
              label={t("statTotal")}
              portalNode={portalNode}
              openDelay={300}
            >
              <Group
                gap={5}
                pl={10}
                c="dimmed"
                aria-label={`${t("statTotal")}: ${totalCount}`}
              >
                <IconPhoto size={14} aria-hidden="true" />
                <Text
                  size="xs"
                  fw={600}
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {totalCount}
                </Text>
              </Group>
            </PortalTooltip>
          </Group>

          <Group gap={2} wrap="nowrap">
            <PortalTooltip
              label={t("labelSelectAll")}
              portalNode={portalNode}
            >
              <ActionIcon
                aria-label={t("labelSelectAll")}
                onClick={onSelectAll}
                size="sm"
                variant="subtle"
                color="gray"
              >
                <IconSelectAll size={17} />
              </ActionIcon>
            </PortalTooltip>
            <PortalTooltip
              label={t("labelDeselectAll")}
              portalNode={portalNode}
            >
              <ActionIcon
                aria-label={t("labelDeselectAll")}
                color="gray"
                onClick={onDeselectAll}
                size="sm"
                variant="subtle"
              >
                <IconMinus size={17} />
              </ActionIcon>
            </PortalTooltip>
          </Group>
        </Group>

        <Flex
          gap="xs"
          flex={{ base: "1 0 100%", md: "none" }}
          wrap="nowrap"
        >
          <Button
            variant="default"
            leftSection={<IconArchive size={15} />}
            onClick={onZip}
            loading={loading}
            disabled={selectedCount === 0}
            size="sm"
            h={34}
            flex={{ base: 1, xs: "none" }}
            miw={104}
            styles={buttonLabelStyles}
          >
            {t("downloadZip")}
          </Button>
          <Button
            leftSection={<IconDownload size={15} />}
            onClick={onDownload}
            loading={loading}
            disabled={selectedCount === 0}
            size="sm"
            h={34}
            flex={{ base: 1, xs: "none" }}
            miw={104}
            styles={buttonLabelStyles}
          >
            {t("btnDownload")}
          </Button>
        </Flex>
      </Group>
    </Box>
  );
};

export const Footer = memo(FooterBase);
export default Footer;
