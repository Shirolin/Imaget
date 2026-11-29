import React, { memo } from "react";
import { Stack, Group, Text, Divider, SimpleGrid, Button } from "@mantine/core";
import {
  IconHeart,
  IconBrandGithub,
  IconCoffee,
  IconBug,
  IconPrinter,
  IconPuzzle,
} from "@tabler/icons-react";
import { useI18n } from "../../../hooks/useI18n";
import type { Settings } from "../../../../types";
import { SettingCard } from "../SettingCard";
import { SettingSwitch } from "../SettingSwitch";

interface SupportSectionProps {
  settings: Settings["debug"];
  onUpdateDebug: (updates: Partial<NonNullable<Settings["debug"]>>) => void;
}

export const SupportSection = memo(
  ({ settings, onUpdateDebug }: SupportSectionProps) => {
    const { t } = useI18n();
    return (
      <Stack gap="md">
        <Stack gap="xs">
          <Group gap="xs">
            <Text fw={700} size="11px" c="dark-2" tt="uppercase" style={{ letterSpacing: "0.08em" }}>
              {t("secSupport")}
            </Text>
            <Divider style={{ flex: 1 }} opacity={0.5} />
          </Group>
        </Stack>

        <SimpleGrid cols={{ base: 1, sm: 2, lg: 1 }} spacing="lg">
          <SettingCard
            icon={<IconHeart />}
            title={t("secSupport")}
            iconColor="var(--mantine-color-orange-filled)"
          >
            <Stack gap="xs">
              <Button
                component="a"
                href="https://github.com/Shirolin/Imaget"
                target="_blank"
                rel="noopener noreferrer"
                variant="default"
                color="gray"
                leftSection={<IconBrandGithub size={16} />}
                justify="flex-start"
                fullWidth
              >
                {t("labelGithub")}
              </Button>
              <Group grow gap="xs">
                <Button
                  component="a"
                  href="https://ifdian.net/a/shirolin"
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="default"
                  color="gray"
                  leftSection={
                    <IconCoffee
                      size={16}
                      color="var(--mantine-color-orange-4)"
                    />
                  }
                  justify="flex-start"
                >
                  {t("labelAfdian")}
                </Button>
                <Button
                  component="a"
                  href="https://ko-fi.com/shirolin"
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="default"
                  color="gray"
                  leftSection={
                    <IconHeart
                      size={16}
                      color="var(--mantine-color-pink-4)"
                    />
                  }
                  justify="flex-start"
                >
                  {t("labelKofi")}
                </Button>
              </Group>
              <Group grow gap="xs">
                <Button
                  component="a"
                  href="https://chromewebstore.google.com/detail/mfmldbbkajimckojjgceehiackjpakai"
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="subtle"
                  color="gray"
                  leftSection={<IconPrinter size={16} />}
                  justify="flex-start"
                >
                  PostPress
                </Button>
                <Button
                  component="a"
                  href="https://chromewebstore.google.com/detail/x-puzzle-kit-stitch-split/nadlbdmcfmjinifkoedegmiejfibdikk"
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="subtle"
                  color="gray"
                  leftSection={<IconPuzzle size={16} />}
                  justify="flex-start"
                >
                  X-Puzzle-Kit
                </Button>
              </Group>
            </Stack>
          </SettingCard>

          {import.meta.env.DEV && (
            <SettingCard
              icon={<IconBug />}
              title={t("secDebug")}
              iconColor="var(--mantine-color-red-filled)"
            >
              <SettingSwitch
                label={t("prefSimulateDownloadFailure")}
                checked={settings?.simulateDownloadFailure || false}
                onChange={(e) =>
                  onUpdateDebug({
                    simulateDownloadFailure: e.currentTarget.checked,
                  })
                }
              />
            </SettingCard>
          )}
        </SimpleGrid>
      </Stack>
    );
  },
);
