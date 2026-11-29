import React, { memo } from "react";
import {
  Group,
  Title,
  ActionIcon,
  Text,
  Tooltip,
  SegmentedControl,
  Image,
  Box,
} from "@mantine/core";
import { useI18n } from "../hooks/useI18n";
import {
  IconX,
  IconRefresh,
  IconArrowsDown,
  IconPlayerStop,
  IconPhoto,
  IconSettings,
  IconRadar,
} from "@tabler/icons-react";

interface HeaderProps {
  onClose: () => void;
  onRefresh?: () => void;
  onDeepScan?: () => void;
  onStopDeepScan?: () => void;
  followScanEnabled?: boolean;
  onFollowScanToggle?: (enabled: boolean) => void;
  isScanning?: boolean;
  isDeepScanning?: boolean;
  activeTab: "images" | "settings";
  onTabChange: (tab: "images" | "settings") => void;
  portalNode: HTMLDivElement | null;
}

const HeaderBase: React.FC<HeaderProps> = ({
  onClose,
  onRefresh,
  onDeepScan,
  onStopDeepScan,
  followScanEnabled,
  onFollowScanToggle,
  isScanning,
  isDeepScanning,
  activeTab,
  onTabChange,
  portalNode,
}) => {
  const { t } = useI18n();

  const tabLabel = (icon: React.ReactNode, label: string, active: boolean) => (
    <Group gap={6} wrap="nowrap" px={2}>
      {icon}
      <Text size="xs" fw={active ? 600 : 500} lh={1}>
        {label}
      </Text>
    </Group>
  );

  return (
    <Group
      h={56}
      px="md"
      justify="space-between"
      wrap="nowrap"
      bg="dark.8"
      style={{ borderBottom: "1px solid var(--mantine-color-dark-5)", flexShrink: 0 }}
    >
      <Group gap={10} wrap="nowrap" style={{ minWidth: 0 }}>
        <Image
          src={
            typeof chrome !== "undefined" && chrome.runtime?.getURL
              ? chrome.runtime.getURL("favicon.svg")
              : "/favicon.svg"
          }
          w={22}
          h={22}
          alt=""
          aria-hidden="true"
        />
        <Title
          order={4}
          visibleFrom="xs"
          c="gray.0"
          style={{ letterSpacing: 0.2, fontSize: 15, fontWeight: 700 }}
        >
          Imaget
        </Title>
      </Group>

      <SegmentedControl
        value={activeTab}
        onChange={(val: string) => onTabChange(val as "images" | "settings")}
        data={[
          {
            value: "images",
            label: tabLabel(
              <IconPhoto size={14} aria-hidden="true" />,
              t("tabImages"),
              activeTab === "images",
            ),
          },
          {
            value: "settings",
            label: tabLabel(
              <IconSettings size={14} aria-hidden="true" />,
              t("tabPreferences"),
              activeTab === "settings",
            ),
          },
        ]}
        radius="xl"
        size="xs"
        styles={{
          root: {
            backgroundColor: "var(--mantine-color-dark-9)",
            border: "1px solid var(--mantine-color-dark-5)",
            padding: 2,
            flexShrink: 0,
          },
          indicator: {
            backgroundColor: "var(--mantine-color-dark-4)",
          },
          label: {
            paddingTop: 5,
            paddingBottom: 5,
            color: "var(--mantine-color-dark-1)",
            "&[data-active]": { color: "var(--mantine-color-gray-0)" },
          },
        }}
      />

      <Group gap={2} wrap="nowrap" style={{ flexShrink: 0 }}>
        {onFollowScanToggle && (
          <Tooltip
            label={
              followScanEnabled
                ? t("labelFollowScanOn")
                : t("labelFollowScanOff")
            }
            position="bottom"
            portalProps={{ target: portalNode || undefined }}
          >
            <ActionIcon
              variant={followScanEnabled ? "light" : "subtle"}
              color={followScanEnabled ? "brand" : "gray"}
              onClick={() => onFollowScanToggle(!followScanEnabled)}
              size="md"
              aria-label={
                followScanEnabled
                  ? t("labelFollowScanOn")
                  : t("labelFollowScanOff")
              }
            >
              <IconRadar size={17} />
            </ActionIcon>
          </Tooltip>
        )}

        {isDeepScanning && onStopDeepScan ? (
          <Tooltip
            label={t("labelStopDeepScan")}
            position="bottom"
            portalProps={{ target: portalNode || undefined }}
          >
            <ActionIcon
              variant="light"
              color="red"
              onClick={onStopDeepScan}
              size="md"
              aria-label={t("labelStopDeepScan")}
            >
              <IconPlayerStop size={17} />
            </ActionIcon>
          </Tooltip>
        ) : onDeepScan ? (
          <Tooltip
            label={t("labelDeepScan")}
            position="bottom"
            portalProps={{ target: portalNode || undefined }}
          >
            <ActionIcon
              variant="subtle"
              color="gray"
              onClick={onDeepScan}
              loading={isScanning}
              size="md"
              aria-label={t("labelDeepScan")}
            >
              <IconArrowsDown size={18} />
            </ActionIcon>
          </Tooltip>
        ) : null}

        {onRefresh && (
          <Tooltip
            label={t("labelRefresh")}
            position="bottom"
            portalProps={{ target: portalNode || undefined }}
          >
            <ActionIcon
              variant="subtle"
              color="gray"
              onClick={onRefresh}
              loading={isScanning}
              size="md"
              visibleFrom="xs"
              aria-label={t("labelRefresh")}
            >
              <IconRefresh size={16} />
            </ActionIcon>
          </Tooltip>
        )}

        <Box
          w={1}
          h={18}
          bg="dark.5"
          mx={4}
          visibleFrom="xs"
          aria-hidden="true"
        />

        <Tooltip
          label={t("labelCloseEsc")}
          position="bottom"
          portalProps={{ target: portalNode || undefined }}
        >
          <ActionIcon
            variant="subtle"
            color="gray"
            onClick={onClose}
            size="md"
            aria-label={t("labelCloseEsc")}
          >
            <IconX size={19} />
          </ActionIcon>
        </Tooltip>
      </Group>
    </Group>
  );
};

export const Header = memo(HeaderBase);
export default Header;
