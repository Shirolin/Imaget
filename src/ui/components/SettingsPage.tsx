import { useState, useEffect, useRef, useCallback } from "react";
import {
  Stack,
  Group,
  Title,
  Text,
  Button,
  ScrollArea,
  Badge,
  Transition,
  Alert,
  Box,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import {
  IconSettings,
  IconRestore,
  IconCheck,
  IconAlertTriangle,
} from "@tabler/icons-react";
import { useI18n } from "../hooks/useI18n";
import type { Settings } from "../../types";
import { GeneralSection } from "./settings/sections/GeneralSection";
import { FileSavingSection } from "./settings/sections/FileSavingSection";
import { ExtractionSection } from "./settings/sections/ExtractionSection";
import { FilterDefaultsSection } from "./settings/sections/FilterDefaultsSection";
import { DownloadSection } from "./settings/sections/DownloadSection";
import { SupportSection } from "./settings/sections/SupportSection";

interface SettingsPageProps {
  settings: Settings;
  onUpdate: (
    newSettings: Partial<Settings> | ((prev: Settings) => Settings),
  ) => void;
  onReset: () => void;
  portalNode: HTMLDivElement | null;
}

const settingsColumnStyles = `
  .imaget-settings-cols > * {
    display: block;
    width: 100%;
    margin-bottom: var(--mantine-spacing-lg);
  }
  .imaget-settings-cols > *:last-child {
    margin-bottom: 0;
  }
  @media (min-width: 64em) {
    .imaget-settings-cols {
      column-count: 2;
      column-gap: var(--mantine-spacing-xl);
    }
    .imaget-settings-cols > * {
      break-inside: avoid;
    }
  }
`;

const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdate,
  onReset,
  portalNode,
}) => {
  const { t } = useI18n();
  const [showSaved, setShowSaved] = useState(false);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 只在用户实际改动后提示，避免异步加载设置时误触发“已保存”
  const flashSaved = useCallback(() => {
    setShowSaved(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setShowSaved(false), 2000);
  }, []);

  // Stable handlers to prevent child re-renders
  const handleGeneralChange = useCallback(
    (updates: Partial<Settings["general"]>) => {
      flashSaved();
      onUpdate((prev) => ({
        ...prev,
        general: { ...prev.general, ...updates },
      }));
    },
    [flashSaved, onUpdate],
  );

  const handleFileSavingChange = useCallback(
    (updates: Partial<Settings["fileSaving"]>) => {
      flashSaved();
      onUpdate((prev) => ({
        ...prev,
        fileSaving: { ...prev.fileSaving, ...updates },
      }));
    },
    [flashSaved, onUpdate],
  );

  const handleInterfaceChange = useCallback(
    (updates: Partial<Settings["interfaceBehavior"]>) => {
      flashSaved();
      onUpdate((prev) => ({
        ...prev,
        interfaceBehavior: { ...prev.interfaceBehavior, ...updates },
      }));
    },
    [flashSaved, onUpdate],
  );

  const handleDownloadLogicChange = useCallback(
    (updates: Partial<Settings["downloadLogic"]>) => {
      flashSaved();
      onUpdate((prev) => ({
        ...prev,
        downloadLogic: { ...prev.downloadLogic, ...updates },
      }));
    },
    [flashSaved, onUpdate],
  );

  const handleDownloadControlChange = useCallback(
    (updates: Partial<Settings["downloadControl"]>) => {
      flashSaved();
      onUpdate((prev) => ({
        ...prev,
        downloadControl: { ...prev.downloadControl, ...updates },
      }));
    },
    [flashSaved, onUpdate],
  );

  const handleFilterDefaultsChange = useCallback(
    (updates: Partial<Settings["filterDefaults"]>) => {
      flashSaved();
      onUpdate((prev) => ({
        ...prev,
        filterDefaults: { ...prev.filterDefaults, ...updates },
      }));
    },
    [flashSaved, onUpdate],
  );

  const handleGifStrategyChange = useCallback(
    (val: Settings["gifStrategy"]) => {
      flashSaved();
      onUpdate((prev) => ({
        ...prev,
        gifStrategy: val,
      }));
    },
    [flashSaved, onUpdate],
  );

  const handleDebugChange = useCallback(
    (updates: Partial<NonNullable<Settings["debug"]>>) => {
      flashSaved();
      onUpdate((prev) => ({
        ...prev,
        debug: {
          simulateDownloadFailure:
            updates.simulateDownloadFailure ??
            prev.debug?.simulateDownloadFailure ??
            false,
        },
      }));
    },
    [flashSaved, onUpdate],
  );

  useEffect(
    () => () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    },
    [],
  );

  const handleResetClick = () => {
    modals.openConfirmModal({
      title: t("warning"),
      children: <Text size="sm">{t("warnResetAll")}</Text>,
      labels: { confirm: t("confirm"), cancel: t("cancel") },
      onConfirm: onReset,
      centered: true,
      portalProps: { target: portalNode || undefined },
    });
  };

  const isExtension = Boolean(
    typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id,
  );

  return (
    <ScrollArea
      h="100%"
      offsetScrollbars
      scrollbarSize={6}
      styles={{
        viewport: { paddingRight: 2 },
        thumb: {
          backgroundColor: "var(--mantine-color-dark-4)",
        },
      }}
    >
      <style>{settingsColumnStyles}</style>

      <Box
        p={{ base: "md", sm: "lg", md: "xl" }}
        maw={1080}
        mx="auto"
        w="100%"
      >
        <Stack gap="lg">
          <Group justify="space-between" wrap="nowrap" align="flex-start">
            <Stack gap={4} style={{ minWidth: 0 }}>
              <Group gap="xs" wrap="nowrap">
                <IconSettings
                  size={20}
                  aria-hidden="true"
                  style={{ color: "var(--mantine-color-brand-4)" }}
                />
                <Title order={3} style={{ fontSize: 19 }}>
                  {t("tabPreferences")}
                </Title>
                <Transition
                  mounted={showSaved}
                  transition="fade"
                  duration={300}
                  timingFunction="ease"
                >
                  {(styles) => (
                    <Badge
                      variant="light"
                      color="green"
                      size="xs"
                      aria-live="polite"
                      leftSection={<IconCheck size={10} aria-hidden="true" />}
                      style={{ ...styles, flexShrink: 0 }}
                    >
                      {t("statusSaved")}
                    </Badge>
                  )}
                </Transition>
              </Group>
              {isExtension && (
                <Text size="xs" c="dimmed">
                  {t("infoExtensionEnvironment")}
                </Text>
              )}
            </Stack>
            <Button
              variant="subtle"
              color="red"
              leftSection={<IconRestore size={15} />}
              onClick={handleResetClick}
              size="xs"
              style={{ flexShrink: 0 }}
            >
              {t("resetAllSettings")}
            </Button>
          </Group>

          {!isExtension && (
            <Alert
              color="orange"
              variant="light"
              radius="md"
              icon={<IconAlertTriangle size={16} />}
              p="sm"
            >
              <Text size="xs">{t("warningWebEnvironment")}</Text>
            </Alert>
          )}

          <Box className="imaget-settings-cols">
            <Box>
              <GeneralSection
                settings={settings.general}
                onUpdate={handleGeneralChange}
                portalNode={portalNode}
              />
            </Box>
            <Box>
              <FileSavingSection
                settings={settings.fileSaving}
                onUpdate={handleFileSavingChange}
                portalNode={portalNode}
              />
            </Box>
            <Box>
              <ExtractionSection
                settings={settings.interfaceBehavior}
                onUpdate={handleInterfaceChange}
                portalNode={portalNode}
              />
            </Box>
            <Box>
              <FilterDefaultsSection
                settings={settings.filterDefaults}
                onUpdate={handleFilterDefaultsChange}
                portalNode={portalNode}
              />
            </Box>
            <Box>
              <DownloadSection
                settings={settings}
                onUpdateDownloadLogic={handleDownloadLogicChange}
                onUpdateDownloadControl={handleDownloadControlChange}
                onUpdateGifStrategy={handleGifStrategyChange}
                portalNode={portalNode}
              />
            </Box>
            <Box>
              <SupportSection
                settings={settings.debug}
                onUpdateDebug={handleDebugChange}
              />
            </Box>
          </Box>
        </Stack>
      </Box>
    </ScrollArea>
  );
};

export default SettingsPage;
