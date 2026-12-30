import type { ImageItem, Settings } from "../../types";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_WORKER_TIMEOUT_MS = 10_000;

function normalizeMimeType(type: string): string {
  return type.split(";")[0].trim().toLowerCase();
}

/**
 * 判断 Blob 是否已经是 PNG：
 * 先看归一化 MIME（兼容 `image/png; charset=utf-8`），
 * 再看文件头，避免 `application/octet-stream` 的 PNG 走完整重编码。
 */
export async function isPngBlob(blob: Blob): Promise<boolean> {
  if (normalizeMimeType(blob.type) === "image/png") return true;
  if (blob.size < PNG_SIGNATURE.length) return false;
  try {
    const header = new Uint8Array(
      await blob.slice(0, PNG_SIGNATURE.length).arrayBuffer(),
    );
    return PNG_SIGNATURE.every((byte, index) => header[index] === byte);
  } catch {
    return false;
  }
}

const PNG_WORKER_SOURCE = `
self.onmessage = async (event) => {
  const data = event.data || {};
  const id = data.id;
  const blob = data.blob;
  try {
    const bitmap = await createImageBitmap(blob);
    try {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("OffscreenCanvas 2D context unavailable");
      ctx.drawImage(bitmap, 0, 0);
      const png = await canvas.convertToBlob({ type: "image/png" });
      self.postMessage({ id, blob: png });
    } finally {
      bitmap.close();
    }
  } catch (err) {
    self.postMessage({
      id,
      error: err && err.message ? err.message : String(err),
    });
  }
};
`;

interface PendingWorkerRequest {
  resolve: (blob: Blob | null) => void;
  timer: ReturnType<typeof setTimeout>;
}

let pngWorker: Worker | null = null;
let pngWorkerUrl: string | null = null;
let pngWorkerDisabled = false;
let pngWorkerRequestId = 0;
const pendingWorkerRequests = new Map<number, PendingWorkerRequest>();

function disablePngWorker(reason: Error) {
  if (pngWorkerDisabled && pendingWorkerRequests.size === 0) return;
  pngWorkerDisabled = true;
  if (pngWorker) {
    pngWorker.onmessage = null;
    pngWorker.onerror = null;
    pngWorker.terminate();
    pngWorker = null;
  }
  if (pngWorkerUrl) {
    URL.revokeObjectURL(pngWorkerUrl);
    pngWorkerUrl = null;
  }
  console.warn(
    "[ImageConverter] PNG Worker disabled, falling back to main thread:",
    reason,
  );
  for (const [id, pending] of pendingWorkerRequests) {
    clearTimeout(pending.timer);
    pendingWorkerRequests.delete(id);
    pending.resolve(null);
  }
}

function getPngWorker(): Worker | null {
  if (pngWorkerDisabled) return null;
  if (pngWorker) return pngWorker;
  if (
    typeof Worker === "undefined" ||
    typeof OffscreenCanvas === "undefined" ||
    typeof createImageBitmap === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    pngWorkerDisabled = true;
    return null;
  }
  try {
    pngWorkerUrl = URL.createObjectURL(
      new Blob([PNG_WORKER_SOURCE], { type: "text/javascript" }),
    );
    const worker = new Worker(pngWorkerUrl);
    worker.onmessage = (event: MessageEvent) => {
      const data = event.data as
        | { id?: number; blob?: Blob; error?: string }
        | undefined;
      if (!data || typeof data.id !== "number") return;
      const pending = pendingWorkerRequests.get(data.id);
      if (!pending) return;
      if (data.blob) {
        pendingWorkerRequests.delete(data.id);
        clearTimeout(pending.timer);
        pending.resolve(data.blob);
        return;
      }
      disablePngWorker(new Error(data.error || "PNG Worker encoding failed"));
    };
    worker.onerror = (event: ErrorEvent) => {
      event.preventDefault?.();
      disablePngWorker(new Error(event.message || "PNG Worker error"));
    };
    pngWorker = worker;
    return worker;
  } catch (err) {
    console.warn(
      "[ImageConverter] Failed to create PNG Worker (CSP?), falling back:",
      err,
    );
    pngWorkerDisabled = true;
    if (pngWorkerUrl) {
      URL.revokeObjectURL(pngWorkerUrl);
      pngWorkerUrl = null;
    }
    return null;
  }
}

function convertWithWorker(blob: Blob): Promise<Blob | null> {
  const worker = getPngWorker();
  if (!worker) return Promise.resolve(null);
  return new Promise((resolve) => {
    const id = ++pngWorkerRequestId;
    const timer = setTimeout(() => {
      const pending = pendingWorkerRequests.get(id);
      if (!pending) return;
      pendingWorkerRequests.delete(id);
      disablePngWorker(new Error("PNG Worker timed out"));
      resolve(null);
    }, PNG_WORKER_TIMEOUT_MS);
    pendingWorkerRequests.set(id, { resolve, timer });
    try {
      worker.postMessage({ id, blob });
    } catch (err) {
      clearTimeout(timer);
      pendingWorkerRequests.delete(id);
      disablePngWorker(err instanceof Error ? err : new Error(String(err)));
      resolve(null);
    }
  });
}

async function convertWithOffscreenCanvas(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Failed to get OffscreenCanvas context");
    }
    ctx.drawImage(bitmap, 0, 0);
    return await canvas.convertToBlob({ type: "image/png" });
  } finally {
    bitmap.close();
  }
}

/**
 * 把本地 Blob 绘制进 canvas。
 * 优先 createImageBitmap（JPG/PNG/WebP 等），失败时（如 SVG）退回 <img>。
 * Blob 本身已是本地数据，用 object URL 加载，不存在跨域污染。
 */
async function drawBlobToCanvas(
  blob: Blob,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
): Promise<void> {
  try {
    const imageBitmap = await createImageBitmap(blob);
    canvas.width = imageBitmap.width;
    canvas.height = imageBitmap.height;
    ctx.drawImage(imageBitmap, 0, 0);
    imageBitmap.close();
    return;
  } catch (fastPathErr) {
    console.warn(
      `[ImageConverter] createImageBitmap failed, falling back to <img>:`,
      fastPathErr,
    );
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const imgElement = await new Promise<HTMLImageElement>(
      (resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () =>
          reject(new Error("Failed to load image for conversion (fallback)"));
        element.src = objectUrl;
      },
    );
    canvas.width = imgElement.naturalWidth;
    canvas.height = imgElement.naturalHeight;
    ctx.drawImage(imgElement, 0, 0);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * 将任意可解码的图片 Blob 统一转为 PNG。
 * ClipboardItem 只接受 image/png，因此这里不沿用用户的 targetFormat 设置；
 * GIF 等动图会被压成首帧。
 */
export async function convertBlobToPng(blob: Blob): Promise<Blob> {
  if (await isPngBlob(blob)) {
    // 仅修正 MIME 以满足 ClipboardItem 校验，零拷贝零重编码
    return blob.type === "image/png"
      ? blob
      : blob.slice(0, blob.size, "image/png");
  }

  const mime = normalizeMimeType(blob.type);
  const canUseOffscreen =
    typeof OffscreenCanvas !== "undefined" &&
    typeof createImageBitmap !== "undefined";

  // SVG 体积小且 createImageBitmap 兼容性差，直接走主线程 <img> 兜底
  if (canUseOffscreen && mime !== "image/svg+xml") {
    // 路径 1：Worker + OffscreenCanvas（不阻塞主线程；CSP 拦截或失败时自动熔断）
    const workerResult = await convertWithWorker(blob);
    if (workerResult) return workerResult;

    // 路径 2：主线程 OffscreenCanvas（快于 HTMLCanvasElement.toBlob）
    try {
      return await convertWithOffscreenCanvas(blob);
    } catch (offscreenErr) {
      console.warn(
        "[ImageConverter] OffscreenCanvas failed, falling back to HTMLCanvasElement:",
        offscreenErr,
      );
    }
  }

  // 路径 3：HTMLCanvasElement 兜底（兼容 JSDOM 与 SVG <img>）
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Failed to get canvas context");
  }

  await drawBlobToCanvas(blob, canvas, ctx);

  return new Promise((resolve, reject) => {
    canvas.toBlob((resultBlob) => {
      if (resultBlob) {
        resolve(resultBlob);
      } else {
        reject(new Error("Canvas toBlob failed for image/png"));
      }
    }, "image/png");
  });
}

/**
 * ImageConverter: Handles image format conversion using Canvas API
 */
export async function convertImage(
  blob: Blob,
  img: ImageItem,
  settings: Settings,
): Promise<{ blob: Blob; extension: string }> {
  const targetFormat = settings.downloadLogic?.targetFormat || "original";
  const gifStrategy = settings.gifStrategy || "keep";
  const quality = (settings.downloadLogic?.quality || 85) / 100;

  const originalFormat = img.format.toLowerCase();
  const actualMimeType = blob.type.toLowerCase();

  // 1. Check if conversion is needed
  // Use both metadata and actual blob type for robustness
  const isGif = originalFormat === "gif" || actualMimeType === "image/gif";
  const isWebp = originalFormat === "webp" || actualMimeType === "image/webp";
  const reEncodeWebp = settings.downloadLogic?.reEncodeWebp ?? false;

  let shouldConvert = false;

  // Safe extension extraction
  let extension = "png";
  if (img.url.startsWith("data:")) {
    extension = originalFormat !== "unknown" ? originalFormat : "png";
  } else {
    const urlExt = img.url.split(".").pop()?.split(/[?#]/)[0]?.toLowerCase();
    // Prioritize original format if it's known and consistent with blob
    if (originalFormat !== "unknown" && originalFormat.length <= 5) {
      extension = originalFormat;
    } else {
      extension = urlExt && urlExt.length <= 5 ? urlExt : "png";
    }
  }

  // Final extension cleanup
  if (extension === "jpeg") extension = "jpg";

  // GIF Special Handling: This should take PRECEDENCE over targetFormat
  if (isGif) {
    if (gifStrategy === "keep") {
      // Force .gif extension for kept GIFs
      return { blob, extension: "gif" };
    } else if (gifStrategy === "firstFrame") {
      shouldConvert = true;
    } else if (gifStrategy === "skip") {
      // If we somehow reached here with skip strategy (e.g. processor sniffer failure)
      // we throw to allow processor to catch and skip
      throw new Error("SKIP_GIF");
    }
  }

  // WebP Re-encoding logic
  if (isWebp && reEncodeWebp) {
    shouldConvert = true;
  }

  // Global format conversion (only if not already handled by gifStrategy or if it's a non-GIF)
  if (targetFormat !== "original") {
    // If target format is different from original, or if it's a GIF being flattened
    if (targetFormat !== originalFormat || isGif) {
      shouldConvert = true;
    }
  }

  if (!shouldConvert) {
    return { blob, extension };
  }

  // 2. Perform conversion using Canvas
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Failed to get canvas context");
  }

  try {
    await drawBlobToCanvas(blob, canvas, ctx);

    // Determine target mime type
    let finalMimeType = "image/png";
    let finalExt = "png";

    let effectiveTargetFormat = targetFormat as string;
    if (targetFormat === "original") {
      // If we are forced to convert but want to keep "original",
      // we use webp for webp re-encoding, and fallback to png for others (like GIF)
      effectiveTargetFormat = isWebp && reEncodeWebp ? "webp" : "png";
    }

    switch (effectiveTargetFormat) {
      case "webp":
        finalMimeType = "image/webp";
        finalExt = "webp";
        break;
      case "jpg":
      case "jpeg":
        finalMimeType = "image/jpeg";
        finalExt = "jpg";
        break;
      case "avif":
        finalMimeType = "image/avif";
        finalExt = "avif";
        break;
      case "bmp":
        finalMimeType = "image/bmp";
        finalExt = "bmp";
        break;
      case "png":
      default:
        finalMimeType = "image/png";
        finalExt = "png";
        break;
    }

    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (resultBlob) => {
          if (resultBlob) {
            resolve({ blob: resultBlob, extension: finalExt });
          } else {
            reject(new Error(`Canvas toBlob failed for ${finalMimeType}`));
          }
        },
        finalMimeType,
        quality,
      );
    });
  } catch (err) {
    console.error(`[ImageConverter] Final conversion failed:`, err);
    throw err;
  }
}
