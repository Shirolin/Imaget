import { defaultSettings, type Settings } from "../types";
import { t, setLocale } from "../core/utils/i18n";

/**
 * 后台逻辑：
 * 1. 监听快捷键/点击触发 Content Script
 * 2. 集中管理 Context Menu (右键菜单)
 * 3. 处理下载分发 (Chrome API 限速/并发)
 */

// 处理图标点击
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;

  const result = await chrome.storage.local.get("imaget_settings");
  const settings = (result.imaget_settings || defaultSettings) as Settings;

  if (settings.interfaceBehavior?.showInSidebar) {
    chrome.sidePanel.open({ tabId: tab.id }).catch((err) => {
      console.warn("[Background] Failed to open side panel:", err);
    });
  } else {
    // 禁用侧边栏自动打开，改用消息触发 Content Script 弹窗
    chrome.tabs.sendMessage(tab.id, { action: "toggle-sniffer" }).catch(() => {
      // 如果 Content Script 尚未加载，可能需要先注入
      console.warn(
        "[Background] Failed to send toggle message, script might not be ready",
      );
    });
  }
});

// 动态配置侧边栏策略
const updateSidePanelBehavior = async () => {
  const result = await chrome.storage.local.get("imaget_settings");
  const settings = (result.imaget_settings || defaultSettings) as Settings;

  if (typeof chrome.sidePanel?.setPanelBehavior === "function") {
    chrome.sidePanel
      .setPanelBehavior({
        openPanelOnActionClick: !!settings.interfaceBehavior?.showInSidebar,
      })
      .catch(() => {});
  }
};

// 监听设置变化以更新行为
let currentMenuLocale: string | null = null;

const syncContextMenuLocale = (settings?: Settings) => {
  if (!settings) return;
  const language = settings.general?.language ?? "auto";
  if (language === currentMenuLocale) return;
  currentMenuLocale = language;
  setLocale(language);
  // 语言变化时重建菜单，使右键文案立即反映新语言
  setupContextMenus();
};

chrome.storage.onChanged.addListener((changes) => {
  if (changes.imaget_settings) {
    updateSidePanelBehavior();
    syncContextMenuLocale(
      changes.imaget_settings.newValue as Settings | undefined,
    );
  }
});

// 初始化设置
chrome.runtime.onInstalled.addListener(async () => {
  const result = await chrome.storage.local.get("imaget_settings");
  if (!result.imaget_settings) {
    await chrome.storage.local.set({ imaget_settings: defaultSettings });
    syncContextMenuLocale(defaultSettings);
  } else {
    syncContextMenuLocale(result.imaget_settings as Settings);
  }
  updateSidePanelBehavior();
  setupDeclarativeNetRequestRules();
});

// 每次浏览器/扩展启动时确保规则正确应用
chrome.runtime.onStartup.addListener(() => {
  setupDeclarativeNetRequestRules();
});

// 消息转发中心
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  // 处理调试日志同步（仅开发模式下由 Content 发送）
  if (message.type === "DEBUG_LOG") {
    // 生产环境静默
    return false;
  }

  // 悬浮按钮 hover 时的预热 ping：仅需唤醒 SW，无实际负载
  if (message.type === "PING") {
    sendResponse({ success: true });
    return false;
  }

  if (message.type === "FETCH_BLOB") {
    const { url, referer } = message.payload as {
      url: string;
      referer?: string;
    };

    const sendFetchResponse = (payload: {
      success: boolean;
      arrayBuffer?: string;
      mimeType?: string;
      error?: string;
    }) => {
      try {
        sendResponse(payload);
      } catch (e) {
        console.error("sendResponse failed (payload too large?):", e);
      }
    };

    const cached = getCachedFetchBlob(url);
    if (cached) {
      sendFetchResponse({
        success: true,
        arrayBuffer: cached.base64,
        mimeType: cached.mimeType,
      });
      return false;
    }

    let pending = fetchBlobInFlight.get(url);
    if (!pending) {
      // 规范澄清：Chrome 扩展 Service Worker 无法在普通 fetch 中真正自定义 Referer (属于 Forbidden Headers)。
      // 此处能成功绕过防盗链主要是因为 SW 处于插件特权域，其发起的 fetch 请求不会被浏览器强制标记
      // 跨域沙盒特征（如 Sec-Fetch-Site: cross-site），使得 CDN 防火墙放行。
      pending = fetchBlobFromNetwork(url, referer)
        .then((payload) => {
          setCachedFetchBlob(url, payload);
          return payload;
        })
        .finally(() => {
          fetchBlobInFlight.delete(url);
        });
      fetchBlobInFlight.set(url, pending);
    }

    pending.then(
      (payload) => {
        sendFetchResponse({
          success: true,
          arrayBuffer: payload.base64,
          mimeType: payload.mimeType,
        });
      },
      (err) => {
        try {
          sendResponse({
            success: false,
            error: err instanceof Error ? err.message : String(err),
          });
        } catch (e) {
          console.warn("[Background] sendResponse failed (FETCH_BLOB):", e);
        }
      },
    );
    return true; // 保持异步
  }

  // 代理抓取 + 直接落盘：整条链路在 SW 内完成，大体积数据无需跨进程回传内容脚本
  if (message.type === "PROXY_DOWNLOAD") {
    const { candidates, referer, filename, conflictAction } = message.payload;
    (async () => {
      let lastErr: unknown;
      for (const url of candidates as string[]) {
        const t0 = performance.now();
        let tFetch = 0;
        let tEncode = 0;
        try {
          const res = await fetch(
            url,
            referer ? { headers: { Referer: referer } } : undefined,
          );
          if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

          const contentLength = res.headers.get("content-length");
          if (contentLength && parseInt(contentLength, 10) > 50 * 1024 * 1024) {
            throw new Error(
              "Target resource size exceeds proxy safe limits (50MB)",
            );
          }

          const mimeType = res.headers.get("content-type") || "";
          const buffer = await res.arrayBuffer();
          tFetch = performance.now() - t0;
          if (buffer.byteLength > 50 * 1024 * 1024) {
            throw new Error(
              "Blob payload size exceeds proxy safe limits (50MB)",
            );
          }

          const tEnc0 = performance.now();
          const base64 = blobToBase64(buffer);
          tEncode = performance.now() - tEnc0;
          const dataUrl = `data:${mimeType || "image/png"};base64,${base64}`;

          const downloadId = await chrome.downloads.download({
            url: dataUrl,
            filename,
            conflictAction: conflictAction || "uniquify",
            saveAs: false,
          });
          console.debug(
            `[Imaget] proxy-download ${(buffer.byteLength / 1024).toFixed(0)}KB: fetch ${tFetch.toFixed(0)}ms, encode ${tEncode.toFixed(0)}ms, total ${(performance.now() - t0).toFixed(0)}ms`,
          );
          sendResponse({ success: true, downloadId });
          return;
        } catch (err) {
          lastErr = err;
        }
      }
      sendResponse({
        success: false,
        error:
          lastErr instanceof Error
            ? lastErr.message
            : String(lastErr ?? "All proxy download candidates failed"),
      });
    })();
    return true; // 保持异步
  }

  if (message.type === "DOWNLOAD_URL_REQUEST") {
    const { url, filename, conflictAction } = message.payload;
    // 注意：chrome.downloads.download 的 headers 仅允许 XHR 安全头（如
    // Content-Disposition/Content-Type），Referer 属被禁止的请求头，设置无效。
    // 受防盗链保护的域名必须走 FETCH_BLOB 代理抓取，因此这里不再传 headers。
    chrome.downloads.download(
      {
        url,
        filename,
        conflictAction: conflictAction || "uniquify",
        saveAs: false,
      },
      (downloadId) => {
        if (chrome.runtime.lastError) {
          sendResponse({
            success: false,
            error: chrome.runtime.lastError.message,
          });
        } else {
          sendResponse({ success: true, downloadId });
        }
      },
    );
    return true;
  }

  if (message.type === "DOWNLOAD_REQUEST") {
    const { arrayBuffer, mimeType, filename, conflictAction } = message.payload;
    try {
      // 在 MV3 Service Worker 中 URL.createObjectURL 不可用，
      // 且由于 arrayBuffer 已经是 base64 字符串，我们直接使用 Data URL 方案
      const dataUrl = `data:${mimeType || "image/png"};base64,${arrayBuffer}`;

      chrome.downloads.download(
        {
          url: dataUrl,
          filename: filename,
          conflictAction: conflictAction || "uniquify",
          saveAs: false,
        },
        (downloadId) => {
          if (chrome.runtime.lastError) {
            sendResponse({
              success: false,
              error: chrome.runtime.lastError.message,
            });
          } else {
            sendResponse({ success: true, downloadId });
          }
        },
      );
    } catch (err) {
      sendResponse({ success: false, error: String(err) });
    }
    return true; // 保持异步
  }

  // 检查下载状态
  if (message.type === "CHECK_DOWNLOAD") {
    chrome.downloads.search({ id: message.payload.id }, (results) => {
      if (results && results[0]) {
        sendResponse({ status: results[0].state });
      } else {
        sendResponse({ status: "error" });
      }
    });
    return true;
  }

  return false;
});

/**
 * FETCH_BLOB 代理安全上限：45MB（base64 膨胀 1.33x 后仍低于 sendMessage 的 64MiB 硬上限）
 */
const FETCH_BLOB_MAX_BYTES = 45 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;

/**
 * FETCH_BLOB 内存 LRU 缓存：单条 <= 10MB，总缓存 <= 32MB，TTL 60s
 */
const FETCH_CACHE_MAX_ENTRY_BYTES = 10 * 1024 * 1024;
const FETCH_CACHE_MAX_TOTAL_BYTES = 32 * 1024 * 1024;
const FETCH_CACHE_TTL_MS = 60_000;

interface FetchBlobPayload {
  base64: string;
  mimeType: string;
  byteLength: number;
}

interface FetchBlobCacheEntry extends FetchBlobPayload {
  expiresAt: number;
}

const fetchBlobCache = new Map<string, FetchBlobCacheEntry>();
let fetchBlobCacheTotalBytes = 0;
const fetchBlobInFlight = new Map<string, Promise<FetchBlobPayload>>();

function getCachedFetchBlob(url: string): FetchBlobPayload | null {
  const entry = fetchBlobCache.get(url);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    fetchBlobCache.delete(url);
    fetchBlobCacheTotalBytes -= entry.byteLength;
    return null;
  }
  // 刷新 LRU 顺序（Map 以插入顺序迭代，末尾为最近使用）
  fetchBlobCache.delete(url);
  fetchBlobCache.set(url, entry);
  return {
    base64: entry.base64,
    mimeType: entry.mimeType,
    byteLength: entry.byteLength,
  };
}

function setCachedFetchBlob(url: string, payload: FetchBlobPayload): void {
  if (payload.byteLength > FETCH_CACHE_MAX_ENTRY_BYTES) return;
  const existing = fetchBlobCache.get(url);
  if (existing) {
    fetchBlobCache.delete(url);
    fetchBlobCacheTotalBytes -= existing.byteLength;
  }
  fetchBlobCache.set(url, {
    ...payload,
    expiresAt: Date.now() + FETCH_CACHE_TTL_MS,
  });
  fetchBlobCacheTotalBytes += payload.byteLength;
  for (const [key, entry] of fetchBlobCache) {
    if (fetchBlobCacheTotalBytes <= FETCH_CACHE_MAX_TOTAL_BYTES) break;
    fetchBlobCache.delete(key);
    fetchBlobCacheTotalBytes -= entry.byteLength;
  }
}

async function fetchBlobFromNetwork(
  url: string,
  referer?: string,
): Promise<FetchBlobPayload> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: referer ? { Referer: referer } : undefined,
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

    const contentLength = res.headers.get("content-length");
    if (contentLength && parseInt(contentLength, 10) > FETCH_BLOB_MAX_BYTES) {
      throw new Error("Target resource size exceeds proxy safe limits (45MB)");
    }

    const mimeType = res.headers.get("content-type") || "";
    const buffer = await res.arrayBuffer();
    if (buffer.byteLength > FETCH_BLOB_MAX_BYTES) {
      throw new Error("Blob payload size exceeds proxy safe limits (45MB)");
    }

    const base64 = blobToBase64(buffer);
    return { base64, mimeType, byteLength: buffer.byteLength };
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error("Fetch timed out after 15s");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * ArrayBuffer → Base64：优先使用原生 Uint8Array.prototype.toBase64（Chrome 140+，C++ 实现），
 * 不可用时回退分块 String.fromCharCode 避免栈溢出，chunks.join 避免大字符串反复拼接拷贝
 */
function blobToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const nativeToBase64 = (bytes as Uint8Array & { toBase64?: () => string })
    .toBase64;
  if (typeof nativeToBase64 === "function") {
    return nativeToBase64.call(bytes);
  }
  const chunkSize = 32768;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(chunks.join(""));
}

/**
 * 配置 Declarative Net Request 规则，绕过微博等防盗链
 */
async function setupDeclarativeNetRequestRules() {
  if (typeof chrome.declarativeNetRequest === "undefined") return;

  const rules: chrome.declarativeNetRequest.Rule[] = [
    {
      id: 1,
      priority: 1,
      action: {
        type: chrome.declarativeNetRequest.RuleActionType.MODIFY_HEADERS,
        requestHeaders: [
          {
            header: "Referer",
            operation: chrome.declarativeNetRequest.HeaderOperation.SET,
            value: "https://weibo.com/",
          },
          {
            header: "Origin",
            operation: chrome.declarativeNetRequest.HeaderOperation.REMOVE,
          },
        ],
      },
      condition: {
        urlFilter: "||sinaimg.cn",
        resourceTypes: [
          chrome.declarativeNetRequest.ResourceType.IMAGE,
          chrome.declarativeNetRequest.ResourceType.XMLHTTPREQUEST,
        ],
      },
    },
    {
      id: 2,
      priority: 1,
      action: {
        type: chrome.declarativeNetRequest.RuleActionType.MODIFY_HEADERS,
        requestHeaders: [
          {
            header: "Referer",
            operation: chrome.declarativeNetRequest.HeaderOperation.SET,
            value: "https://www.pixiv.net/",
          },
          {
            header: "Origin",
            operation: chrome.declarativeNetRequest.HeaderOperation.REMOVE,
          },
        ],
      },
      condition: {
        urlFilter: "||i.pximg.net",
        resourceTypes: [
          chrome.declarativeNetRequest.ResourceType.IMAGE,
          chrome.declarativeNetRequest.ResourceType.XMLHTTPREQUEST,
        ],
      },
    },
    {
      id: 3,
      priority: 1,
      action: {
        type: chrome.declarativeNetRequest.RuleActionType.MODIFY_HEADERS,
        requestHeaders: [
          {
            header: "Origin",
            operation: chrome.declarativeNetRequest.HeaderOperation.SET,
            value: "https://www.reddit.com",
          },
          {
            header: "Referer",
            operation: chrome.declarativeNetRequest.HeaderOperation.SET,
            value: "https://www.reddit.com/",
          },
        ],
      },
      condition: {
        urlFilter: "||redd.it",
        resourceTypes: [
          chrome.declarativeNetRequest.ResourceType.IMAGE,
          chrome.declarativeNetRequest.ResourceType.XMLHTTPREQUEST,
        ],
      },
    },
  ];

  try {
    const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
    const existingIds = existingRules.map((r) => r.id);

    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: existingIds,
      addRules: rules,
    });
    console.log("[Background] DeclarativeNetRequest rules set successfully.");
  } catch (err) {
    console.error(
      "[Background] Failed to update declarativeNetRequest rules:",
      err,
    );
  }
}

/**
 * 右键菜单管理
 */
function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    // 根菜单
    chrome.contextMenus.create({
      id: "imaget-root",
      title: t("menuRoot"),
      contexts: ["all"],
    });

    // 1. 一键下载当前图片
    chrome.contextMenus.create({
      id: "save-image-smart",
      parentId: "imaget-root",
      title: t("menuSaveImageSmart"),
      contexts: ["image"],
    });

    chrome.contextMenus.create({
      id: "save-image-as-webp",
      parentId: "save-image-smart",
      title: t("menuSaveAsWebP"),
      contexts: ["image"],
    });

    chrome.contextMenus.create({
      id: "save-image-as-jpg",
      parentId: "save-image-smart",
      title: t("menuSaveAsJPG"),
      contexts: ["image"],
    });

    chrome.contextMenus.create({
      id: "save-image-as-png",
      parentId: "save-image-smart",
      title: t("menuSaveAsPNG"),
      contexts: ["image"],
    });

    chrome.contextMenus.create({
      id: "sep1",
      parentId: "imaget-root",
      type: "separator",
      contexts: ["all"],
    });

    // 2. 打开控制台
    chrome.contextMenus.create({
      id: "open-dashboard",
      parentId: "imaget-root",
      title: t("menuOpenDashboard"),
      contexts: ["all"],
    });
  });
}

// 监听右键点击
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;

  if (info.menuItemId === "open-dashboard") {
    chrome.sidePanel.open({ tabId: tab.id }).catch((err) => {
      console.warn(
        "[Background] Failed to open side panel from context menu:",
        err,
      );
    });
    return;
  }

  if (String(info.menuItemId).startsWith("save-image-as-")) {
    const format = String(info.menuItemId).split("-").pop(); // webp, jpg, png
    chrome.tabs
      .sendMessage(tab.id, {
        type: "CONTEXT_SAVE_SINGLE",
        payload: {
          srcUrl: info.srcUrl,
          targetFormat: format,
        },
      })
      .catch((err) => {
        console.warn(
          "[Background] Failed to send CONTEXT_SAVE_SINGLE message:",
          err,
        );
      });
  }
});
