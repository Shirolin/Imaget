import React, { useState, useCallback, useRef, useEffect, memo } from "react";
import {
  Box,
  ActionIcon,
  Tooltip,
  Group,
  Stack,
  Text,
  Image,
} from "@mantine/core";
import {
  IconZoomIn,
  IconZoomOut,
  IconRotate,
  IconArrowsMaximize,
  IconFocus2,
  IconX,
  IconChevronLeft,
  IconChevronRight,
} from "@tabler/icons-react";
import { useI18n } from "../hooks/useI18n";
import { type ImageItem } from "../../types";
import { useProtectedImageUrl } from "../hooks/useProtectedImageUrl";

interface ImagePreviewProps {
  item: ImageItem;
  onClose: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  currentIndex: number;
  total: number;
  portalNode: HTMLDivElement | null;
}

const ImagePreviewBase: React.FC<ImagePreviewProps> = ({
  item,
  onClose,
  onNext,
  onPrev,
  currentIndex,
  total,
  portalNode,
}) => {
  const { t } = useI18n();
  const url = item.url;
  // 借助受保护的图片 Hook 加载后台转换的 blob URL
  const displaySrc = useProtectedImageUrl(url);
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const currentOffsetRef = useRef({ x: 0, y: 0 });
  const requestRef = useRef<number | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && onNext) onNext();
      if (e.key === "ArrowLeft" && onPrev) onPrev();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, onNext, onPrev]);

  const handleZoom = useCallback((delta: number) => {
    setScale((prev) => Math.min(Math.max(prev + delta, 0.1), 10));
  }, []);

  const handleRotate = useCallback(() => {
    setRotation((prev) => (prev + 90) % 360);
  }, []);

  const handleReset = useCallback(() => {
    setScale(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
    currentOffsetRef.current = { x: 0, y: 0 };
  }, []);

  const handleOriginalSize = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    currentOffsetRef.current = { x: 0, y: 0 };
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX - currentOffsetRef.current.x,
      y: e.clientY - currentOffsetRef.current.y,
    };
  };

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging) return;

      const updatePosition = () => {
        const newX = e.clientX - dragStartRef.current.x;
        const newY = e.clientY - dragStartRef.current.y;

        currentOffsetRef.current = { x: newX, y: newY };
        setOffset({ x: newX, y: newY });
        requestRef.current = null;
      };

      if (requestRef.current === null) {
        requestRef.current = requestAnimationFrame(updatePosition);
      }
    },
    [isDragging],
  );

  const handleMouseUp = () => {
    setIsDragging(false);
    if (requestRef.current !== null) {
      cancelAnimationFrame(requestRef.current);
      requestRef.current = null;
    }
  };

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      handleZoom(delta);
    };

    const container = containerRef.current;
    if (container) {
      container.addEventListener("wheel", handleWheel, { passive: false });
    }
    return () => {
      if (container) container.removeEventListener("wheel", handleWheel);
    };
  }, [handleZoom]);

  return (
    <Box
      ref={containerRef}
      bg="dark.9"
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        cursor: isDragging ? "grabbing" : "grab",
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      {/* Navigation - Prev */}
      {onPrev && (
        <Box
          style={{
            position: "absolute",
            left: 20,
            top: "50%",
            transform: "translateY(-50%)",
            zIndex: 100,
          }}
        >
          <ActionIcon
            variant="filled"
            color="dark.6"
            size={48}
            radius={100}
            onClick={(e) => {
              e.stopPropagation();
              onPrev();
            }}
            style={{
              backgroundColor: "rgba(30, 30, 30, 0.6)",
              backdropFilter: "blur(8px)",
              border: "1px solid var(--mantine-color-dark-4)",
            }}
          >
            <IconChevronLeft size={24} />
          </ActionIcon>
        </Box>
      )}

      {/* Navigation - Next */}
      {onNext && (
        <Box
          style={{
            position: "absolute",
            right: 20,
            top: "50%",
            transform: "translateY(-50%)",
            zIndex: 100,
          }}
        >
          <ActionIcon
            variant="filled"
            color="dark.6"
            size={48}
            radius={100}
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            style={{
              backgroundColor: "rgba(30, 30, 30, 0.6)",
              backdropFilter: "blur(8px)",
              border: "1px solid var(--mantine-color-dark-4)",
            }}
          >
            <IconChevronRight size={24} />
          </ActionIcon>
        </Box>
      )}

      <Box
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale}) rotate(${rotation}deg)`,
          transition: isDragging
            ? "none"
            : "transform 0.15s cubic-bezier(0.2, 0, 0, 1)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <Box style={{ pointerEvents: "auto" }}>
          <Image
            src={displaySrc}
            alt="Preview"
            draggable={false}
            referrerPolicy="no-referrer"
            onDragStart={(e: React.DragEvent) => e.preventDefault()}
            onError={(event) => {
              const currentTarget = event.currentTarget;
              if (
                currentTarget.src.includes("i.pximg.net") &&
                (currentTarget.src.includes("/img-original/") ||
                  currentTarget.src.includes("/novel-cover-original/")) &&
                currentTarget.src.endsWith(".jpg")
              ) {
                currentTarget.src = currentTarget.src.replace(/\.jpg$/, ".png");
              }
            }}
            style={{
              maxWidth: "90vw",
              maxHeight: "90vh",
              objectFit: "contain",
              userSelect: "none",
              borderRadius: 6,
              boxShadow: "var(--mantine-shadow-xl)",
            }}
          />
        </Box>
      </Box>

      <Box
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          position: "absolute",
          bottom: 16,
          left: 0,
          right: 0,
          zIndex: 10,
          paddingInline: 16,
          display: "flex",
          justifyContent: "center",
        }}
      >
        <Stack gap="xs" align="center">
          <Text
            size="10px"
            fw={700}
            c="gray.3"
            style={{ fontVariantNumeric: "tabular-nums", letterSpacing: 0.3 }}
            aria-label={`${currentIndex + 1} / ${total}`}
          >
            {currentIndex + 1} / {total}
          </Text>
          <Group
            gap={4}
            px={8}
            py={6}
            bg="dark.7"
            justify="center"
            wrap="wrap"
            style={{
              borderRadius: 24,
              border: "1px solid var(--mantine-color-dark-4)",
              boxShadow: "var(--mantine-shadow-lg)",
            }}
          >
            <Group gap={2} wrap="nowrap">
              <Tooltip
                label={t("labelZoomOut")}
                position="top"
                openDelay={500}
                portalProps={{ target: portalNode || undefined }}
              >
                <ActionIcon
                  variant="subtle"
                  color="gray.2"
                  radius="xl"
                  size="md"
                  onClick={() => handleZoom(-0.2)}
                  aria-label={t("labelZoomOut")}
                >
                  <IconZoomOut size={18} />
                </ActionIcon>
              </Tooltip>

              <Text size="xs" fw={700} w={32} ta="center" c="gray.2">
                {Math.round(scale * 100)}%
              </Text>

              <Tooltip
                label={t("labelZoomIn")}
                position="top"
                openDelay={500}
                portalProps={{ target: portalNode || undefined }}
              >
                <ActionIcon
                  variant="subtle"
                  color="gray.2"
                  radius="xl"
                  size="md"
                  onClick={() => handleZoom(0.2)}
                  aria-label={t("labelZoomIn")}
                >
                  <IconZoomIn size={18} />
                </ActionIcon>
              </Tooltip>
            </Group>

            <Box w={1} h={16} bg="dark.4" visibleFrom="xs" />

            <Group gap={2} wrap="nowrap">
              <Tooltip
                label={t("labelRotate")}
                position="top"
                openDelay={500}
                portalProps={{ target: portalNode || undefined }}
              >
                <ActionIcon
                  variant="subtle"
                  color="gray.2"
                  radius="xl"
                  size="md"
                  onClick={handleRotate}
                  aria-label={t("labelRotate")}
                >
                  <IconRotate size={18} />
                </ActionIcon>
              </Tooltip>

              <Tooltip
                label={t("labelFit")}
                position="top"
                openDelay={500}
                portalProps={{ target: portalNode || undefined }}
              >
                <ActionIcon
                  variant="subtle"
                  color="gray.2"
                  radius="xl"
                  size="md"
                  onClick={handleReset}
                  aria-label={t("labelFit")}
                >
                  <IconArrowsMaximize size={18} />
                </ActionIcon>
              </Tooltip>

              <Tooltip
                label={t("labelOriginalSize")}
                position="top"
                openDelay={500}
                portalProps={{ target: portalNode || undefined }}
              >
                <ActionIcon
                  variant="subtle"
                  color="gray.2"
                  radius="xl"
                  size="md"
                  onClick={handleOriginalSize}
                  aria-label={t("labelOriginalSize")}
                >
                  <IconFocus2 size={18} />
                </ActionIcon>
              </Tooltip>
            </Group>

            <Box w={1} h={16} bg="dark.4" />

            <Tooltip
              label={t("labelCloseEsc")}
              position="top"
              openDelay={500}
              portalProps={{ target: portalNode || undefined }}
            >
              <ActionIcon
                variant="subtle"
                color="gray.2"
                radius="xl"
                size="md"
                onClick={onClose}
                aria-label={t("labelCloseEsc")}
              >
                <IconX size={18} />
              </ActionIcon>
            </Tooltip>
          </Group>
        </Stack>
      </Box>

      <Stack
        gap={2}
        px={10}
        py={8}
        visibleFrom="sm"
        style={{
          position: "absolute",
          top: 16,
          left: 16,
          pointerEvents: "none",
          borderRadius: "var(--mantine-radius-md)",
          backgroundColor: "rgba(12, 13, 14, 0.5)",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          backdropFilter: "blur(6px)",
        }}
      >
        <Text size="10px" c="dark-1" lh={1.5}>
          {t("hintWheel")}
        </Text>
        <Text size="10px" c="dark-1" lh={1.5}>
          {t("hintDrag")}
        </Text>
        <Text size="10px" c="dark-1" lh={1.5}>
          {t("hintClick")}
        </Text>
      </Stack>
    </Box>
  );
};

export const ImagePreview = memo(ImagePreviewBase);
export default ImagePreview;
