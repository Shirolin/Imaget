import type { IPlatformAdapter } from "./interface";
import { type Settings, defaultSettings } from "../../types";

const SAME_ORIGIN_FETCH_TIMEOUT_MS = 15_000;

type StaticMembersOfUint8Array = typeof Uint8Array & {
  fromBase64?: (base64: string) => Uint8Array;
};

export class ExtensionAdapter implements IPlatformAdapter {
  env = "extension" as const;

  private isValidContext(): boolean {
    return !!(typeof chrome !== "undefined" && chrome.runtime?.id);
  }

  /**
   * 同源图片在内容脚本直接 fetch 即可（远快于 SW 代理 + base64 往返）。
   * 非同源或失败返回 null，由调用方静默回退到后台代理，避免在宿主页面产生 CORS 报错。
   */
  private async tryFetchSameOrigin(url: string): Promise<Blob | null> {
    if (typeof window === "undefined") return null;
    let origin: string;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return null;
      }
      origin = parsed.origin;
    } catch {
      return null;
    }
    if (origin !== window.location.origin) return null;

    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      SAME_ORIGIN_FETCH_TIMEOUT_MS,
    );
    try {
      const res = await fetch(url, {
        credentials: "include",
        signal: controller.signal,
      });
      if (!res.ok) return null;
      return await res.blob();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchBlob(url: string, referer?: string): Promise<Blob> {
    if (!this.isValidContext())
      throw new Error("Extension context invalidated");

    // 本地资源直接抓取
    if (url.startsWith("blob:") || url.startsWith("data:")) {
      const resp = await fetch(url);
      return await resp.blob();
    }

    // 同源快速路径：直接在内容脚本取回，失败静默回退后台代理
    const sameOriginBlob = await this.tryFetchSameOrigin(url);
    if (sameOriginBlob) return sameOriginBlob;

    // 远程资源通过后台代理（使用 base64 字符串传输：MV3 sendMessage 只做 JSON 序列化）
    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage(
          {
            type: "FETCH_BLOB",
            payload: { url, referer },
          },
          async (response) => {
            if (chrome.runtime.lastError)
              return reject(chrome.runtime.lastError);
            if (response?.success && response.arrayBuffer) {
              const mimeType = response.mimeType || "application/octet-stream";
              // 优先原生 Uint8Array.fromBase64（Chrome 140+，C++ 实现），省去 data: URL + fetch 往返
              const fromBase64 = (Uint8Array as StaticMembersOfUint8Array)
                .fromBase64;
              if (typeof fromBase64 === "function") {
                try {
                  const bytes = fromBase64.call(
                    Uint8Array,
                    response.arrayBuffer,
                  );
                  const buffer = bytes.buffer as ArrayBuffer;
                  const blob =
                    bytes.byteOffset === 0 &&
                    bytes.byteLength === buffer.byteLength
                      ? new Blob([buffer], { type: mimeType })
                      : new Blob([new Uint8Array(bytes)], { type: mimeType });
                  resolve(blob);
                  return;
                } catch {
                  // 回退 dataUrl 解码
                }
              }
              // 回退：使用原生的 fetch(dataUrl) 代替手动 atob 和 Uint8Array 遍历
              const dataUrl = `data:${mimeType};base64,${response.arrayBuffer}`;
              try {
                const res = await fetch(dataUrl);
                const blob = await res.blob();
                resolve(blob);
              } catch (e) {
                reject(
                  new Error(
                    "Failed to decode blob from background: " + String(e),
                  ),
                );
              }
            } else {
              reject(
                new Error(response?.error || "Fetch failed in background"),
              );
            }
          },
        );
      } catch (err) {
        reject(err);
      }
    });
  }

  storage = {
    async get<T>(key: string, defaultVal?: T): Promise<T> {
      if (typeof chrome === "undefined" || !chrome.storage)
        return defaultVal as T;
      return new Promise((resolve) => {
        chrome.storage.local.get([key], (res) => {
          resolve((res[key] as T) ?? defaultVal!);
        });
      });
    },
    async set(key: string, value: unknown): Promise<void> {
      if (typeof chrome === "undefined" || !chrome.storage) return;
      return new Promise((resolve) => {
        chrome.storage.local.set({ [key]: value }, () => resolve());
      });
    },
  };

  async download(
    blob: Blob,
    filename: string,
    conflictAction?: "uniquify" | "overwrite" | "prompt",
  ): Promise<void> {
    if (!this.isValidContext()) return;

    // 将 blob 转为 base64 传输（sendMessage 不支持直接传 Blob/ArrayBuffer）
    // 使用原生的 FileReader 代替手动循环，性能更佳且不会溢出堆栈
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        // 提取 base64 部分 (data:image/xxx;base64,xxxx)
        const base64Content = result.split(",")[1];
        resolve(base64Content);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage(
          {
            type: "DOWNLOAD_REQUEST",
            payload: {
              arrayBuffer: base64,
              mimeType: blob.type,
              filename,
              conflictAction: conflictAction || "uniquify",
            },
          },
          (response) => {
            if (chrome.runtime.lastError) {
              reject(chrome.runtime.lastError);
            } else if (response && !response.success) {
              reject(new Error(response.error));
            } else {
              resolve();
            }
          },
        );
      } catch (err) {
        reject(err);
      }
    });
  }

  async downloadUrl(
    url: string,
    filename: string,
    conflictAction?: "uniquify" | "overwrite" | "prompt",
  ): Promise<void> {
    if (!this.isValidContext()) return;

    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage(
          {
            type: "DOWNLOAD_URL_REQUEST",
            payload: {
              url,
              filename,
              conflictAction: conflictAction || "uniquify",
            },
          },
          (response) => {
            if (chrome.runtime.lastError) {
              reject(chrome.runtime.lastError);
            } else if (response && !response.success) {
              reject(new Error(response.error));
            } else {
              resolve();
            }
          },
        );
      } catch (err) {
        reject(err);
      }
    });
  }

  ping(): void {
    if (!this.isValidContext()) return;
    // Fire-and-forget：仅用于唤醒 MV3 Service Worker，不关心响应
    chrome.runtime.sendMessage({ type: "PING" }).catch(() => {});
  }

  async proxyDownload(
    candidates: string[],
    referer: string | undefined,
    filename: string,
    conflictAction?: "uniquify" | "overwrite" | "prompt",
  ): Promise<void> {
    if (!this.isValidContext())
      throw new Error("Extension context invalidated");

    const { promise, resolve, reject } = Promise.withResolvers<void>();
    try {
      chrome.runtime.sendMessage(
        {
          type: "PROXY_DOWNLOAD",
          payload: {
            candidates,
            referer,
            filename,
            conflictAction: conflictAction || "uniquify",
          },
        },
        (response) => {
          if (chrome.runtime.lastError) {
            reject(chrome.runtime.lastError);
          } else if (response && !response.success) {
            reject(new Error(response.error));
          } else {
            resolve();
          }
        },
      );
    } catch (err) {
      reject(err);
    }
    return promise;
  }

  openOptionsPage(): void {
    if (this.isValidContext()) chrome.runtime.openOptionsPage();
  }
  async getSettings(): Promise<Settings> {
    return this.storage.get<Settings>("imaget_settings", defaultSettings);
  }
}
