import { afterEach, describe, expect, it, vi } from "vitest";
import { ExtensionAdapter } from "../adapters/extension";
import type { IPlatformAdapter } from "../adapters/interface";
import { ImageProcessor } from "../processor";
import { defaultSettings } from "../../types";

function makeAdapter(
  fetchBlob: IPlatformAdapter["fetchBlob"] = vi.fn(
    async () => new Blob(["png"], { type: "image/png" }),
  ),
): IPlatformAdapter {
  return {
    env: "extension",
    fetchBlob,
    download: vi.fn(async () => undefined),
    openOptionsPage: vi.fn(),
    storage: {
      get: vi.fn(async (_key, defaultVal) => defaultVal),
      set: vi.fn(async () => undefined),
    },
    getSettings: vi.fn(async () => defaultSettings),
  };
}

describe("ImageProcessor.fetchImageAsPng cache", () => {
  it("dedupes concurrent requests and serves repeat copies from cache", async () => {
    const adapter = makeAdapter();
    const processor = new ImageProcessor(adapter);
    const url = "https://example.com/cache-hit.png";

    const [first, second] = await Promise.all([
      processor.fetchImageAsPng(url),
      processor.fetchImageAsPng(url),
    ]);
    expect(adapter.fetchBlob).toHaveBeenCalledTimes(1);
    expect(first).toBe(second);

    const third = await processor.fetchImageAsPng(url);
    expect(third).toBe(first);
    expect(adapter.fetchBlob).toHaveBeenCalledTimes(1);
  });

  it("prefetchImageAsPng warms the cache so a later copy reuses it", async () => {
    const adapter = makeAdapter();
    const processor = new ImageProcessor(adapter);
    const url = "https://example.com/prefetch.png";

    processor.prefetchImageAsPng(url);
    // 重复预热不应发起第二次抓取
    processor.prefetchImageAsPng(url);

    await vi.waitFor(() => expect(adapter.fetchBlob).toHaveBeenCalledTimes(1));
    const blob = await processor.fetchImageAsPng(url);
    expect(blob).toBeInstanceOf(Blob);
    expect(adapter.fetchBlob).toHaveBeenCalledTimes(1);
  });

  it("does not cache failures and allows retry to recover", async () => {
    const fetchBlob = vi.fn(async (): Promise<Blob> => {
      throw new Error("boom");
    });
    const adapter = makeAdapter(fetchBlob);
    const processor = new ImageProcessor(adapter);
    const url = "https://example.com/retry.png";

    await expect(processor.fetchImageAsPng(url)).rejects.toThrow();
    fetchBlob.mockImplementation(
      async () => new Blob(["png"], { type: "image/png" }),
    );

    const blob = await processor.fetchImageAsPng(url);
    expect(blob).toBeInstanceOf(Blob);
  });
});

describe("ExtensionAdapter.fetchBlob", () => {
  type Uint8ArrayWithFromBase64 = typeof Uint8Array & {
    fromBase64?: (base64: string) => Uint8Array;
  };
  const Uint8ArrayStatic = Uint8Array as Uint8ArrayWithFromBase64;
  const originalFromBase64 = Uint8ArrayStatic.fromBase64;

  afterEach(() => {
    if (originalFromBase64) {
      Uint8ArrayStatic.fromBase64 = originalFromBase64;
    } else {
      delete Uint8ArrayStatic.fromBase64;
    }
    vi.unstubAllGlobals();
  });

  it("fetches same-origin http images directly without messaging the SW", async () => {
    const origin = window.location.origin;
    const blob = new Blob(["png"], { type: "image/png" });
    const fetchMock = vi.fn(async () => ({
      ok: true,
      blob: async () => blob,
    }));
    const sendMessage = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("chrome", { runtime: { id: "ext", sendMessage } });

    const adapter = new ExtensionAdapter();
    const result = await adapter.fetchBlob(`${origin}/assets/a.png`, origin);

    expect(result).toBe(blob);
    expect(fetchMock).toHaveBeenCalledWith(
      `${origin}/assets/a.png`,
      expect.objectContaining({ credentials: "include" }),
    );
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("falls back to SW proxy for cross-origin images and decodes via fromBase64", async () => {
    Uint8ArrayStatic.fromBase64 = (base64: string) =>
      Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const fetchMock = vi.fn(async () => {
      throw new Error("cross-origin must not be fetched in content script");
    });
    const sendMessage = vi.fn(
      (
        _message: unknown,
        callback: (response: {
          success: boolean;
          arrayBuffer: string;
          mimeType: string;
        }) => void,
      ) => {
        callback({
          success: true,
          arrayBuffer: btoa("png"),
          mimeType: "image/png",
        });
      },
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("chrome", { runtime: { id: "ext", sendMessage } });

    const adapter = new ExtensionAdapter();
    const blob = await adapter.fetchBlob(
      "https://cdn.other-site.com/a.png",
      "https://example.com/page",
    );

    expect(blob.type).toBe("image/png");
    expect(blob.size).toBe(3);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledWith(
      {
        type: "FETCH_BLOB",
        payload: {
          url: "https://cdn.other-site.com/a.png",
          referer: "https://example.com/page",
        },
      },
      expect.any(Function),
    );
  });
});
