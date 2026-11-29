import React, { memo } from "react";
import {
  Card,
  Image,
  Text,
  Group,
  Overlay,
  Checkbox,
  Box,
  Stack,
  ActionIcon,
} from "@mantine/core";
import { useI18n } from "../hooks/useI18n";
import {
  IconExternalLink,
  IconCopy,
  IconDownload,
  IconEye,
  IconCheck,
  IconPhoto,
  IconPhotoOff,
} from "@tabler/icons-react";
import { type ImageItem, getFormatColor } from "../../types";
import { PortalTooltip } from "./common/PortalTooltip";
import { GlassActionIcon } from "./common/GlassActionIcon";
import {
  revealThumbnailImage,
  syncCachedThumbnail,
  markThumbnailError,
} from "../utils/thumbnail-state";
import { useProtectedImageUrl } from "../hooks/useProtectedImageUrl";

interface ImageCardProps {
  item: ImageItem;
  layout?: "grid" | "columns" | "list";
  onSelect: (id: string, isShift?: boolean) => void;
  onPreview?: (id: string) => void;
  onDownload?: (item: ImageItem) => void;
  portalNode: HTMLDivElement | null;
}

const chipStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  height: 20,
  padding: "0 6px",
  borderRadius: 6,
  backgroundColor: "rgba(12, 13, 14, 0.68)",
  backdropFilter: "blur(6px)",
  border: "1px solid rgba(255, 255, 255, 0.10)",
  fontVariantNumeric: "tabular-nums",
  lineHeight: 1,
  whiteSpace: "nowrap",
};

export const imageThumbStyles = `
  .imaget-thumb {
    position: relative;
    overflow: hidden;
    background:
      linear-gradient(135deg, rgba(255, 255, 255, 0.035), rgba(255, 255, 255, 0)),
      var(--mantine-color-dark-6);
  }

  .imaget-thumb img {
    opacity: 0;
    transition: opacity 140ms ease-out;
    font-size: 0;
  }

  .imaget-thumb[data-loaded="true"] img {
    opacity: 1;
  }

  .imaget-thumb__placeholder,
  .imaget-thumb__error {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--mantine-color-dark-2);
    pointer-events: none;
    transition: opacity 120ms ease-out;
  }

  .imaget-thumb[data-loaded="true"] .imaget-thumb__placeholder,
  .imaget-thumb__error {
    opacity: 0;
  }

  .imaget-thumb[data-error="true"] .imaget-thumb__placeholder,
  .imaget-thumb[data-error="true"] img {
    opacity: 0;
  }

  .imaget-thumb[data-error="true"] .imaget-thumb__error {
    opacity: 1;
  }

  .imaget-card__size {
    display: none;
  }

  @media (min-width: 24em) {
    .imaget-card__size {
      display: inline;
    }
  }

  .imaget-card__actions {
    opacity: 0;
    transform: translateY(4px);
    transition: opacity 180ms ease, transform 180ms ease;
  }

  .imaget-card:hover .imaget-card__actions,
  .imaget-card:focus-within .imaget-card__actions,
  .imaget-card[data-selected="true"] .imaget-card__actions {
    opacity: 1;
    transform: translateY(0);
  }

  @media (hover: none) {
    .imaget-card__actions {
      opacity: 1;
      transform: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .imaget-thumb img,
    .imaget-thumb__placeholder,
    .imaget-thumb__error,
    .imaget-card__actions {
      transition: none;
    }
  }
`;

export const ImageThumbStyles = () => <style>{imageThumbStyles}</style>;

interface ImageThumbProps {
  item: ImageItem;
  isSvg: boolean;
  height?: number;
  width?: { base: number; xs: number };
  radius?: string;
  fit: "cover" | "contain";
}

const ImageThumb: React.FC<ImageThumbProps> = ({
  item,
  isSvg,
  height,
  width,
  radius,
  fit,
}) => {
  const { t } = useI18n();
  const imageRef = React.useCallback((node: HTMLImageElement | null) => {
    if (node) syncCachedThumbnail(node);
  }, []);
  // 对于受限 CDN，使用代理 Blob URL
  const displaySrc = useProtectedImageUrl(item.url);

  return (
    <Box
      data-image-thumb
      className="imaget-thumb"
      role="img"
      aria-label={t("imgAlt")}
      style={{
        width: width ? undefined : "100%",
        height,
        borderRadius: radius ? "var(--mantine-radius-sm)" : undefined,
      }}
      w={width}
      h={height}
    >
      <Box className="imaget-thumb__placeholder" aria-hidden="true">
        <IconPhoto size={height && height <= 80 ? 18 : 24} stroke={1.5} />
      </Box>
      <Image
        ref={imageRef}
        src={displaySrc}
        w="100%"
        h="100%"
        radius={radius}
        alt=""
        fit={fit}
        bg={isSvg ? "dark.6" : "transparent"}
        loading="lazy"
        referrerPolicy="no-referrer"
        onLoad={(event) => {
          void revealThumbnailImage(event.currentTarget);
        }}
        onError={(event) => {
          const currentTarget = event.currentTarget;
          if (
            currentTarget.src.includes("i.pximg.net") &&
            (currentTarget.src.includes("/img-original/") ||
              currentTarget.src.includes("/novel-cover-original/")) &&
            currentTarget.src.endsWith(".jpg")
          ) {
            currentTarget.src = currentTarget.src.replace(/\.jpg$/, ".png");
            return;
          }
          markThumbnailError(currentTarget);
        }}
      />
      <Stack className="imaget-thumb__error" gap={6} align="center">
        <IconPhotoOff size={height && height <= 80 ? 16 : 22} stroke={1.5} />
        <Text size="10px" c="dimmed" lh={1}>
          {t("imgLoadError")}
        </Text>
      </Stack>
    </Box>
  );
};

const ImageMetaChips: React.FC<{
  item: ImageItem;
  showFormat?: boolean;
}> = ({ item, showFormat = true }) => {
  const hasSize = item.width > 0 && item.height > 0;
  const hasBytes = item.sizeKB > 0;

  return (
    <Group gap={6} wrap="nowrap" align="center">
      {(hasSize || hasBytes) && (
        <Box style={chipStyle}>
          <Text size="10px" c="gray.2" fw={500}>
            {hasSize && `${item.width}×${item.height}`}
            {hasBytes && (
              <span className="imaget-card__size">
                {hasSize ? " · " : ""}
                {item.sizeKB} KB
              </span>
            )}
          </Text>
        </Box>
      )}
      {showFormat && (
        <Box style={chipStyle}>
          <Text size="10px" fw={700} c={getFormatColor(item.format)}>
            {item.format}
          </Text>
        </Box>
      )}
    </Group>
  );
};

const ImageCardBase: React.FC<ImageCardProps> = ({
  item,
  layout = "grid",
  onSelect,
  onPreview,
  onDownload,
  portalNode,
}) => {
  const { t } = useI18n();
  const [hovered, setHovered] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(item.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isSvg = item.format === "SVG";

  if (layout === "list") {
    return (
      <Card
        className="imaget-card"
        withBorder
        radius="md"
        padding="xs"
        style={{
          cursor: "pointer",
          borderColor: item.isSelected
            ? "var(--mantine-color-brand-6)"
            : "var(--mantine-color-dark-5)",
          transition: "background-color 0.15s ease, border-color 0.15s ease",
          backgroundColor: hovered
            ? "var(--mantine-color-dark-5)"
            : "var(--mantine-color-dark-6)",
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={(e) => onSelect(item.id, e.shiftKey)}
      >
        <Group align="center" gap="md" wrap="nowrap">
          <ImageThumb
            item={item}
            isSvg={isSvg}
            width={{ base: 56, xs: 72 }}
            height={56}
            radius="sm"
            fit={isSvg ? "contain" : "cover"}
          />
          <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
            <Text size="xs" truncate fw={500} c="gray.2">
              {item.url}
            </Text>
            <ImageMetaChips item={item} />
          </Stack>
          <Group gap={4} wrap="nowrap">
            <Group gap={4} wrap="nowrap" visibleFrom="sm">
              <PortalTooltip
                label={t("labelOpenLink")}
                position="bottom"
                portalNode={portalNode}
              >
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    window.open(item.url, "_blank");
                  }}
                  aria-label={t("labelOpenLink")}
                >
                  <IconExternalLink size={15} />
                </ActionIcon>
              </PortalTooltip>
              <PortalTooltip
                label={copied ? t("labelCopied") : t("labelCopyLink")}
                position="bottom"
                portalNode={portalNode}
              >
                <ActionIcon
                  variant="subtle"
                  color={copied ? "teal" : "gray"}
                  size="sm"
                  onClick={handleCopy}
                  aria-label={copied ? t("labelCopied") : t("labelCopyLink")}
                >
                  {copied ? <IconCheck size={15} /> : <IconCopy size={15} />}
                </ActionIcon>
              </PortalTooltip>
            </Group>

            <PortalTooltip
              label={t("labelPreview")}
              position="bottom"
              portalNode={portalNode}
            >
              <ActionIcon
                variant="subtle"
                color="gray"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onPreview?.(item.id);
                }}
                aria-label={t("labelPreview")}
              >
                <IconEye size={15} />
              </ActionIcon>
            </PortalTooltip>
            <PortalTooltip
              label={t("labelSaveFile")}
              position="bottom"
              portalNode={portalNode}
            >
              <ActionIcon
                variant="subtle"
                color="gray"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onDownload?.(item);
                }}
                aria-label={t("labelSaveFile")}
              >
                <IconDownload size={15} />
              </ActionIcon>
            </PortalTooltip>
            <Box
              onClick={(e) => e.stopPropagation()}
              style={{ display: "flex", paddingInline: 4 }}
            >
              <Checkbox
                checked={item.isSelected}
                onChange={() => onSelect(item.id, false)}
                size="xs"
                color="brand"
                aria-label={t("labelSelectImage", [item.filename || item.url])}
              />
            </Box>
          </Group>
        </Group>
      </Card>
    );
  }

  return (
    <Card
      className="imaget-card"
      withBorder
      radius="md"
      padding={0}
      style={{
        cursor: "pointer",
        transform: hovered ? "translateY(-2px)" : "none",
        borderColor: item.isSelected
          ? "var(--mantine-color-brand-6)"
          : "var(--mantine-color-dark-5)",
        boxShadow: [
          item.isSelected
            ? "inset 0 0 0 1px var(--mantine-color-brand-6)"
            : null,
          hovered ? "var(--mantine-shadow-md)" : null,
        ]
          .filter(Boolean)
          .join(", ") || undefined,
        transition: "transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease",
        overflow: "hidden",
        backgroundColor: "var(--mantine-color-dark-6)",
        willChange: "transform",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={(e) => onSelect(item.id, e.shiftKey)}
      data-selected={item.isSelected || undefined}
    >
      <Card.Section style={{ position: "relative", overflow: "hidden" }}>
        <ImageThumb
          item={item}
          isSvg={isSvg}
          height={layout === "columns" ? 300 : 160}
          fit={isSvg ? "contain" : "cover"}
        />

        <Box
          style={{
            position: "absolute",
            top: 8,
            left: 8,
            right: 8,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 6,
            zIndex: 2,
            pointerEvents: "none",
          }}
        >
          <Box style={{ minWidth: 0, overflow: "hidden" }}>
            <ImageMetaChips item={item} showFormat={false} />
          </Box>
          <Box style={{ ...chipStyle, flexShrink: 0 }}>
            <Text size="10px" fw={700} c={getFormatColor(item.format)}>
              {item.format}
            </Text>
          </Box>
        </Box>

        <Box
          className="imaget-card__actions"
          style={{
            position: "absolute",
            bottom: 8,
            right: 8,
            left: 8,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            zIndex: 3,
          }}
        >
          <Group
            gap={2}
            p={3}
            style={{
              borderRadius: 100,
              backgroundColor: "rgba(12, 13, 14, 0.72)",
              backdropFilter: "blur(8px)",
              border: "1px solid rgba(255, 255, 255, 0.10)",
            }}
          >
            <GlassActionIcon
              label={t("labelOpenLink")}
              portalNode={portalNode}
              icon={<IconExternalLink size={16} />}
              onClick={(e) => {
                e.stopPropagation();
                window.open(item.url, "_blank");
              }}
            />
            <GlassActionIcon
              label={copied ? t("labelCopied") : t("labelCopyLink")}
              portalNode={portalNode}
              icon={copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
              color={copied ? "teal.4" : "gray.0"}
              onClick={handleCopy}
            />
            <GlassActionIcon
              label={t("labelPreview")}
              portalNode={portalNode}
              icon={<IconEye size={16} />}
              onClick={(e) => {
                e.stopPropagation();
                onPreview?.(item.id);
              }}
            />
            <GlassActionIcon
              label={t("labelSaveFile")}
              portalNode={portalNode}
              icon={<IconDownload size={16} />}
              onClick={(e) => {
                e.stopPropagation();
                onDownload?.(item);
              }}
            />
          </Group>

          <Box
            onClick={(e) => e.stopPropagation()}
            style={{
              display: "flex",
              opacity: item.isSelected ? 1 : 0.75,
              transition: "opacity 0.15s ease",
            }}
          >
            <Checkbox
              checked={item.isSelected}
              onChange={() => onSelect(item.id, false)}
              size="sm"
              color="brand"
              aria-label={t("labelSelectImage", [item.filename || item.url])}
              styles={{
                input: {
                  cursor: "pointer",
                  backgroundColor: "rgba(12, 13, 14, 0.6)",
                  backdropFilter: "blur(6px)",
                  borderColor: "rgba(255, 255, 255, 0.28)",
                },
              }}
            />
          </Box>
        </Box>
      </Card.Section>

      {item.isSelected && (
        <Overlay
          color="var(--mantine-color-brand-9)"
          backgroundOpacity={0.12}
          zIndex={1}
          style={{ pointerEvents: "none" }}
        />
      )}
    </Card>
  );
};
export const ImageCard = memo(ImageCardBase);
export default ImageCard;
