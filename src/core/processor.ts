import JSZip from "jszip";
import { type ImageItem, type Settings } from "../types";
import type { IPlatformAdapter } from "./adapters/interface";
import { runConcurrent } from "./utils/concurrency";
import { formatDate, generateFilename } from "./utils/filename-generator";
import { convertBlobToPng, convertImage } from "./utils/image-converter";
import { UrlResolver } from "./utils/url-resolver";

interface ProcessResult {
  blob: Blob;
  filename: string;
}

interface PngCacheEntry {
  blob: Blob;
  byteLength: number;
  expiresAt: number;
}

const PNG_CACHE_TTL_MS = 60_000;
const PNG_CACHE_MAX_ENTRY_BYTES = 12 * 1024 * 1024;
const PNG_CACHE_MAX_TOTAL_BYTES = 36 * 1024 * 1024;

/**
 * ImageProcessor: 100% 对齐旧项目核心逻辑
 * 处理并发、重试、文件名生成及下载分发
 */
export class ImageProcessor {
  private adapter: IPlatformAdapter;
  private pngCache = new Map<string, PngCacheEntry>();
  private pngCacheTotalBytes = 0;
  private pngInFlight = new Map<string, Promise<Blob>>();

  constructor(adapter: IPlatformAdapter) {
    this.adapter = adapter;
  }

  /** 预热后台 SW，降低悬浮按钮点击后首条消息的冷启动延迟 */
  warmup(): void {
    this.adapter.ping?.();
  }

  /**
   * 处理单张图片：GIF 过滤、获取数据、格式转换、生成文件名
   * 返回处理结果或 null（表示应跳过）
   */
  private async processSingleImage(
    img: ImageItem,
    settings: Settings,
    index: number,
    total: number,
  ): Promise<ProcessResult | null> {
    // GIF 过滤策略: skip
    if (img.format.toLowerCase() === "gif" && settings.gifStrategy === "skip") {
      return null;
    }

    // 1. 获取数据 (Referer 镜像)；失败时按站点回退候选重试
    //    （如 pixiv 原图扩展名猜测错误 404 → 换扩展名 → 最后回退 master 缩略图）
    let blob = await this.fetchBlobWithFallback(img.url, img.pageUrl);

    // 2. 核心逻辑：格式转换
    let extension: string | undefined;
    try {
      const converted = await convertImage(blob, img, settings);
      blob = converted.blob;
      extension = converted.extension;
    } catch (convErr) {
      if (convErr instanceof Error && convErr.message === "SKIP_GIF") {
        return null;
      }
      console.warn(
        `[Processor] Format conversion failed, using original:`,
        convErr,
      );
    }

    // 3. 格式化完整保存路径 (含子文件夹与变量替换)
    const filename = generateFilename(
      img,
      settings,
      { index: index + 1, total },
      extension,
    );
    return { blob, filename };
  }

  /**
   * 取回单张图片并统一转成 PNG（供剪贴板等不落盘场景使用）。
   * 复用后台代理抓取与站点回退候选，避免直接 fetch 触发跨域限制。
   * 内置 PNG Blob LRU 缓存（TTL 60s）与 in-flight 去重：重复复制同一张图直接命中。
   */
  async fetchImageAsPng(url: string, pageUrl?: string): Promise<Blob> {
    const cached = this.getCachedPng(url);
    if (cached) return cached;

    const pending = this.pngInFlight.get(url);
    if (pending) return pending;

    const task = (async () => {
      const blob = await this.fetchBlobWithFallback(url, pageUrl);
      const png = await convertBlobToPng(blob);
      this.setCachedPng(url, png);
      return png;
    })();
    this.pngInFlight.set(url, task);
    try {
      return await task;
    } finally {
      this.pngInFlight.delete(url);
    }
  }

  /**
   * 预热取图+转 PNG：悬浮按钮 hover 时调用，提前完成网络抓取与格式转换。
   * 已命中缓存或已有 in-flight 时直接返回；失败静默忽略。
   */
  prefetchImageAsPng(url: string, pageUrl?: string): void {
    if (this.pngInFlight.has(url)) return;
    if (this.getCachedPng(url)) return;
    void this.fetchImageAsPng(url, pageUrl).catch(() => {});
  }

  private getCachedPng(url: string): Blob | null {
    const entry = this.pngCache.get(url);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.pngCache.delete(url);
      this.pngCacheTotalBytes -= entry.byteLength;
      return null;
    }
    // 刷新 LRU 顺序
    this.pngCache.delete(url);
    this.pngCache.set(url, entry);
    return entry.blob;
  }

  private setCachedPng(url: string, blob: Blob): void {
    const byteLength = blob.size;
    if (byteLength > PNG_CACHE_MAX_ENTRY_BYTES) return;
    const existing = this.pngCache.get(url);
    if (existing) {
      this.pngCache.delete(url);
      this.pngCacheTotalBytes -= existing.byteLength;
    }
    this.pngCache.set(url, {
      blob,
      byteLength,
      expiresAt: Date.now() + PNG_CACHE_TTL_MS,
    });
    this.pngCacheTotalBytes += byteLength;
    for (const [key, entry] of this.pngCache) {
      if (this.pngCacheTotalBytes <= PNG_CACHE_MAX_TOTAL_BYTES) break;
      this.pngCache.delete(key);
      this.pngCacheTotalBytes -= entry.byteLength;
    }
  }

  /**
   * 按「原 URL → 站点回退候选」顺序抓取，返回第一个成功的 Blob。
   */
  private async fetchBlobWithFallback(
    url: string,
    pageUrl?: string,
  ): Promise<Blob> {
    const referer =
      pageUrl || (typeof window !== "undefined" ? window.location.href : "");
    const candidates = [url, ...UrlResolver.getFallbackUrls(url)];
    let lastErr: unknown;
    for (const candidate of candidates) {
      try {
        const blob = await this.adapter.fetchBlob(candidate, referer);
        if (candidate !== url) {
          this.sendDebugLog({
            message: `Primary fetch failed, fallback succeeded: ${candidate}`,
          });
        }
        return blob;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error
      ? lastErr
      : new Error(String(lastErr ?? "All fetch candidates failed"));
  }

  /**
   * 获取并发数配置
   */
  private getConcurrency(total: number, settings: Settings): number {
    const max = settings.downloadControl?.maxConcurrency;
    if (max !== undefined && max > 0) return max;
    if (max === 0) return total;
    return 5;
  }

  private canDownloadOriginalUrlDirectly(
    img: ImageItem,
    settings: Settings,
  ): boolean {
    if (!this.adapter.downloadUrl) return false;
    if (!/^https?:\/\//i.test(img.url)) return false;
    if (settings.downloadLogic?.targetFormat !== "original") return false;
    if (img.format.toLowerCase() === "gif") return false;
    if (
      img.format.toLowerCase() === "webp" &&
      settings.downloadLogic?.reEncodeWebp
    ) {
      return false;
    }
    if (
      this.adapter.env === "extension" &&
      img.pageUrl?.trim() &&
      !this.hasSameOrigin(img.url, img.pageUrl)
    ) {
      return false;
    }
    // 微博、Pixiv 和 Reddit 具有极其严格的防盗链，且 chrome.downloads.download 在网络底层无法被拦截修改 Referer/Origin，
    // 因此必须强制走 background.js 的 Blob 代理抓取模式，才能下载到真正的原图而非 403 报错 htm 网页！
    const isProtectedDomain =
      img.url.includes("sinaimg.cn") ||
      img.url.includes("pximg.net") ||
      img.url.includes("redd.it");
    if (isProtectedDomain) {
      return false;
    }
    return true;
  }

  /**
   * 是否可走「后台代理抓取→直接落盘」单消息路径：
   * 无需格式转换（字节原样保存），大体积数据不必回传内容脚本再送回 SW
   */
  private canProxyDownloadDirectly(
    img: ImageItem,
    settings: Settings,
  ): boolean {
    if (!this.adapter.proxyDownload) return false;
    if (this.adapter.env !== "extension") return false;
    if (!/^https?:\/\//i.test(img.url)) return false;
    if (settings.downloadLogic?.targetFormat !== "original") return false;
    if (img.format.toLowerCase() === "gif") return false;
    if (
      img.format.toLowerCase() === "webp" &&
      settings.downloadLogic?.reEncodeWebp
    ) {
      return false;
    }
    return true;
  }

  private hasSameOrigin(imageUrl: string, pageUrl: string): boolean {
    try {
      return new URL(imageUrl).origin === new URL(pageUrl).origin;
    } catch {
      return false;
    }
  }

  /**
   * 发送调试消息（仅在扩展环境中有效）
   */
  private sendDebugLog(payload: Record<string, unknown>): void {
    if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
      chrome.runtime
        .sendMessage({ type: "DEBUG_LOG", payload })
        .catch(() => {});
    }
  }

  /**
   * 批量下载图片 (100% 对齐旧项目并发队列与异常捕获)
   */
  async downloadBatch(
    images: ImageItem[],
    settings: Settings,
    onProgress?: (current: number, total: number) => void,
  ): Promise<void> {
    if (settings.debug?.simulateDownloadFailure) {
      throw new Error("Simulated download failure");
    }
    const total = images.length;
    const CONCURRENCY = this.getConcurrency(total, settings);

    this.sendDebugLog({
      message: `Processor using settings: ${JSON.stringify(settings)}`,
    });

    const { fail: failCount } = await runConcurrent(
      images,
      CONCURRENCY,
      async (img, index) => {
        try {
          if (this.canDownloadOriginalUrlDirectly(img, settings)) {
            const extension = img.format === "UNKNOWN" ? undefined : img.format;
            const filename = generateFilename(
              img,
              settings,
              { index: index + 1, total },
              extension?.toLowerCase(),
            );
            const conflictAction =
              settings.downloadControl?.conflictResolution || "uniquify";

            this.sendDebugLog({
              message: `Preparing direct URL download: ${filename}`,
              filename,
            });

            await this.adapter.downloadUrl!(img.url, filename, conflictAction);
            return;
          }

          if (this.canProxyDownloadDirectly(img, settings)) {
            const extension = img.format === "UNKNOWN" ? undefined : img.format;
            const filename = generateFilename(
              img,
              settings,
              { index: index + 1, total },
              extension?.toLowerCase(),
            );
            const conflictAction =
              settings.downloadControl?.conflictResolution || "uniquify";
            const referer =
              img.pageUrl ||
              (typeof window !== "undefined" ? window.location.href : "");

            this.sendDebugLog({
              message: `Preparing proxy download: ${filename}`,
              filename,
            });

            await this.adapter.proxyDownload!(
              [img.url, ...UrlResolver.getFallbackUrls(img.url)],
              referer,
              filename,
              conflictAction,
            );
            return;
          }

          const result = await this.processSingleImage(
            img,
            settings,
            index,
            total,
          );
          if (!result) return;

          const { blob, filename } = result;

          const conflictAction =
            settings.downloadControl?.conflictResolution || "uniquify";

          this.sendDebugLog({
            message: `Preparing download: ${filename}`,
            filename,
          });

          await this.adapter.download(blob, filename, conflictAction);
        } catch (err) {
          console.error(
            `[Processor] Failed at index ${index} (${img.url}):`,
            err,
          );
          throw err;
        }
      },
      onProgress,
    );

    if (total > 0 && failCount === total) {
      throw new Error(`All ${total} downloads failed`);
    }
  }

  /**
   * 打包为 ZIP 下载 (100% 对齐旧项目资源拉取策略)
   */
  async downloadAsZip(
    images: ImageItem[],
    settings: Settings,
    onProgress?: (current: number, total: number) => void,
  ): Promise<void> {
    if (settings.debug?.simulateDownloadFailure) {
      throw new Error("Simulated download failure");
    }
    const zip = new JSZip();
    const total = images.length;
    const CONCURRENCY = this.getConcurrency(total, settings);

    const { fail: failCount } = await runConcurrent(
      images,
      CONCURRENCY,
      async (img, index) => {
        try {
          const result = await this.processSingleImage(
            img,
            settings,
            index,
            total,
          );
          if (!result) return;

          const { blob, filename } = result;

          // 写入 ZIP
          zip.file(filename, blob);
        } catch (err) {
          console.error(
            `[Processor] ZIP resource fetch failed (${img.url}):`,
            err,
          );
          throw err;
        }
      },
      onProgress ? (current) => onProgress(current, total + 1) : undefined,
    );

    if (total > 0 && failCount === total) {
      throw new Error(`All ${total} resources failed to fetch for ZIP`);
    }

    // 生成 ZIP Blob
    const progressTotal = total + 1;
    const content = await zip.generateAsync({ type: "blob" }, (metadata) => {
      onProgress?.(total + metadata.percent / 100, progressTotal);
    });
    onProgress?.(progressTotal, progressTotal);

    // 解析当前时间与基础模板变量用于 ZIP 命名
    const now = new Date();
    const { dateStr, timeStr } = formatDate(now);
    const pageTitle =
      images[0]?.pageTitle ||
      (typeof document !== "undefined" ? document.title : "Imaget");

    // 支持解析子文件夹中的常用变量
    let cleanSub = settings.fileSaving?.subfolder || "Imaget";
    cleanSub = cleanSub
      .split("{date}")
      .join(dateStr)
      .split("{time}")
      .join(timeStr)
      .split("{title}")
      .join(pageTitle)
      .split("{page_title}")
      .join(pageTitle)
      .replace(/[\\:*?"<>|]/g, "_")
      .replace(/^\/+/, "")
      .replace(/\/+$/, "");

    // 取子目录的最后一级作为 Zip 的前缀名
    const baseName = cleanSub
      ? cleanSub.split("/").pop() || "Imaget"
      : "Imaget";
    const zipFileName = `${baseName}_batch_${dateStr}_${timeStr}.zip`;

    // 组装最终路径：将 Zip 文件也放进指定的子目录下
    const finalZipPath = cleanSub ? `${cleanSub}/${zipFileName}` : zipFileName;

    // 通过适配器执行 ZIP 下载
    await this.adapter.download(content, finalZipPath, "uniquify");
  }
}
