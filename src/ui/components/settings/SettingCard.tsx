import React from "react";
import { Card, Group, Text, Stack, Box } from "@mantine/core";

interface SettingCardProps {
  icon: React.ReactNode;
  title: string;
  iconColor?: string;
  children: React.ReactNode;
}

const cardStyle = {
  transition: "border-color 0.15s ease",
  backgroundColor: "var(--mantine-color-dark-6)",
  borderColor: "var(--mantine-color-dark-5)",
  "&:hover": {
    borderColor: "var(--mantine-color-dark-4)",
  },
};

export const SettingCard: React.FC<SettingCardProps> = ({
  icon,
  title,
  iconColor,
  children,
}) => {
  return (
    <Card withBorder radius="md" p="md" styles={{ root: cardStyle }}>
      <Group mb="md" gap="xs" wrap="nowrap">
        <Box
          w={26}
          h={26}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "var(--mantine-radius-sm)",
            backgroundColor: "var(--mantine-color-dark-5)",
            color: iconColor || "var(--mantine-color-dark-1)",
            flexShrink: 0,
          }}
        >
          {React.isValidElement(icon)
            ? React.cloneElement(
                icon as React.ReactElement<{
                  size?: number;
                  color?: string;
                  "aria-hidden"?: string;
                }>,
                {
                  size: 15,
                  color: "currentColor",
                  "aria-hidden": "true",
                },
              )
            : icon}
        </Box>
        <Text fw={600} size="sm" c="gray.1">
          {title}
        </Text>
      </Group>
      <Stack gap="md">{children}</Stack>
    </Card>
  );
};
