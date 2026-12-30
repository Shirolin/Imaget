/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { convertImage } from "../utils/image-converter";
import { defaultSettings, type ImageItem } from "../../types";

describe("ImageConverter", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("forces conversion for WebP when reEncodeWebp is enabled even if target format is original", async () => {
    const webpBlob = new Blob(["webp content"], { type: "image/webp" });
    const img: ImageItem = {
      id: "1",
      url: "https://example.com/image.webp",
      width: 100,
      height: 100,
      format: "WEBP",
      isSelected: true,
      sizeKB: 10,
    };

    const settings = {
      ...defaultSettings,
      downloadLogic: {
        ...defaultSettings.downloadLogic,
        targetFormat: "original" as const,
        reEncodeWebp: true,
        quality: 80,
      },
    };

    // Mock Canvas and related APIs
    const mockContext = {
      drawImage: vi.fn(),
    };
    const mockCanvas = {
      getContext: vi.fn(() => mockContext),
      toBlob: vi.fn((callback) =>
        callback(new Blob(["converted webp"], { type: "image/webp" })),
      ),
      width: 0,
      height: 0,
    };
    vi.spyOn(document, "createElement").mockImplementation(
      (tagName: string) => {
        if (tagName === "canvas") return mockCanvas as any;
        return {} as any;
      },
    );

    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({
        width: 100,
        height: 100,
        close: vi.fn(),
      })),
    );

    const result = await convertImage(webpBlob, img, settings);

    expect(mockCanvas.getContext).toHaveBeenCalledWith("2d");
    expect(mockCanvas.toBlob).toHaveBeenCalledWith(
      expect.any(Function),
      "image/webp",
      0.8,
    );
    expect(result.extension).toBe("webp");
    expect(await result.blob.text()).toBe("converted webp");
  });

  it("forces conversion for WebP when reEncodeWebp is enabled even if target format is webp", async () => {
    const webpBlob = new Blob(["webp content"], { type: "image/webp" });
    const img: ImageItem = {
      id: "1",
      url: "https://example.com/image.webp",
      width: 100,
      height: 100,
      format: "WEBP",
      isSelected: true,
      sizeKB: 10,
    };

    const settings = {
      ...defaultSettings,
      downloadLogic: {
        ...defaultSettings.downloadLogic,
        targetFormat: "webp" as const,
        reEncodeWebp: true,
        quality: 80,
      },
    };

    // Mock Canvas and related APIs
    const mockContext = {
      drawImage: vi.fn(),
    };
    const mockCanvas = {
      getContext: vi.fn(() => mockContext),
      toBlob: vi.fn((callback) =>
        callback(new Blob(["converted webp"], { type: "image/webp" })),
      ),
      width: 0,
      height: 0,
    };
    vi.spyOn(document, "createElement").mockImplementation(
      (tagName: string) => {
        if (tagName === "canvas") return mockCanvas as any;
        return {} as any;
      },
    );

    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({
        width: 100,
        height: 100,
        close: vi.fn(),
      })),
    );

    const result = await convertImage(webpBlob, img, settings);

    expect(mockCanvas.getContext).toHaveBeenCalledWith("2d");
    expect(mockCanvas.toBlob).toHaveBeenCalledWith(
      expect.any(Function),
      "image/webp",
      0.8,
    );
    expect(result.extension).toBe("webp");
  });

  it("skips conversion for WebP when reEncodeWebp is disabled and target format is original", async () => {
    const webpBlob = new Blob(["webp content"], { type: "image/webp" });
    const img: ImageItem = {
      id: "1",
      url: "https://example.com/image.webp",
      width: 100,
      height: 100,
      format: "WEBP",
      isSelected: true,
      sizeKB: 10,
    };

    const settings = {
      ...defaultSettings,
      downloadLogic: {
        ...defaultSettings.downloadLogic,
        targetFormat: "original" as const,
        reEncodeWebp: false,
      },
    };

    const spyCreateElement = vi.spyOn(document, "createElement");

    const result = await convertImage(webpBlob, img, settings);

    expect(spyCreateElement).not.toHaveBeenCalledWith("canvas");
    expect(result.blob).toBe(webpBlob);
    expect(result.extension).toBe("webp");
  });
});

describe("PNG passthrough & OffscreenCanvas encoding", () => {
  const PNG_BYTES = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01,
  ]);

  async function loadConverter() {
    vi.resetModules();
    return await import("../utils/image-converter");
  }

  function mockHtmlCanvas() {
    const drawImage = vi.fn();
    const mockContext = { drawImage };
    const mockCanvas = {
      getContext: vi.fn(() => mockContext),
      toBlob: vi.fn((callback: (blob: Blob | null) => void) =>
        callback(new Blob(["canvas png"], { type: "image/png" })),
      ),
      width: 0,
      height: 0,
    };
    vi.spyOn(document, "createElement").mockImplementation(
      (tagName: string) => {
        if (tagName === "canvas") return mockCanvas as any;
        return {} as any;
      },
    );
    return { mockCanvas, drawImage };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    // 默认让编码路径走 HTMLCanvasElement 兜底；需要时由用例覆盖
    vi.stubGlobal("Worker", undefined);
    vi.stubGlobal("OffscreenCanvas", undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("isPngBlob accepts image/png with parameters", async () => {
    const { isPngBlob } = await loadConverter();
    const blob = new Blob(["x"], { type: "image/png; charset=utf-8" });
    expect(await isPngBlob(blob)).toBe(true);
  });

  it("isPngBlob detects PNG magic bytes when MIME is not image/png", async () => {
    const { isPngBlob } = await loadConverter();
    expect(
      await isPngBlob(new Blob([PNG_BYTES], { type: "application/octet-stream" })),
    ).toBe(true);
    expect(
      await isPngBlob(new Blob(["not png"], { type: "application/octet-stream" })),
    ).toBe(false);
    expect(
      await isPngBlob(
        new Blob([new Uint8Array([0x89, 0x50])], {
          type: "application/octet-stream",
        }),
      ),
    ).toBe(false);
  });

  it("passes through image/png; charset=utf-8 without re-encoding", async () => {
    const { convertBlobToPng } = await loadConverter();
    const createBitmap = vi.fn();
    vi.stubGlobal("createImageBitmap", createBitmap);
    const createElement = vi.spyOn(document, "createElement");

    const blob = new Blob(["png-data"], { type: "image/png; charset=utf-8" });
    const result = await convertBlobToPng(blob);

    expect(result.type).toBe("image/png");
    expect(await result.text()).toBe("png-data");
    expect(createBitmap).not.toHaveBeenCalled();
    expect(createElement).not.toHaveBeenCalledWith("canvas");
  });

  it("passes through PNG magic bytes with octet-stream MIME without re-encoding", async () => {
    const { convertBlobToPng } = await loadConverter();
    const createBitmap = vi.fn();
    vi.stubGlobal("createImageBitmap", createBitmap);
    const createElement = vi.spyOn(document, "createElement");

    const blob = new Blob([PNG_BYTES], { type: "application/octet-stream" });
    const result = await convertBlobToPng(blob);

    expect(result.type).toBe("image/png");
    expect(new Uint8Array(await result.arrayBuffer())).toEqual(PNG_BYTES);
    expect(createBitmap).not.toHaveBeenCalled();
    expect(createElement).not.toHaveBeenCalledWith("canvas");
  });

  it("encodes non-PNG via HTMLCanvasElement when OffscreenCanvas is unavailable", async () => {
    const { convertBlobToPng } = await loadConverter();
    const { mockCanvas } = mockHtmlCanvas();
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 100, height: 80, close: vi.fn() })),
    );

    const result = await convertBlobToPng(
      new Blob(["jpeg"], { type: "image/jpeg" }),
    );

    expect(mockCanvas.toBlob).toHaveBeenCalledWith(
      expect.any(Function),
      "image/png",
    );
    expect(mockCanvas.width).toBe(100);
    expect(mockCanvas.height).toBe(80);
    expect(await result.text()).toBe("canvas png");
  });

  it("prefers OffscreenCanvas over HTMLCanvasElement", async () => {
    const { convertBlobToPng } = await loadConverter();
    const expected = new Blob(["offscreen png"], { type: "image/png" });
    const drawImage = vi.fn();
    const convertToBlob = vi.fn(async () => expected);
    class FakeOffscreenCanvas {
      constructor(
        public width: number,
        public height: number,
      ) {}
      getContext = vi.fn(() => ({ drawImage }));
      convertToBlob = convertToBlob;
    }
    vi.stubGlobal("OffscreenCanvas", FakeOffscreenCanvas);
    const bitmap = { width: 640, height: 480, close: vi.fn() };
    vi.stubGlobal("createImageBitmap", vi.fn(async () => bitmap));
    const createElement = vi.spyOn(document, "createElement");

    const result = await convertBlobToPng(
      new Blob(["jpeg"], { type: "image/jpeg" }),
    );

    expect(convertToBlob).toHaveBeenCalledWith({ type: "image/png" });
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0);
    expect(bitmap.close).toHaveBeenCalled();
    expect(result).toBe(expected);
    expect(createElement).not.toHaveBeenCalledWith("canvas");
  });

  it("falls back to HTMLCanvasElement when OffscreenCanvas fails", async () => {
    const { convertBlobToPng } = await loadConverter();
    class FailingOffscreenCanvas {
      constructor(
        public width: number,
        public height: number,
      ) {}
      getContext = vi.fn(() => ({ drawImage: vi.fn() }));
      convertToBlob = vi.fn(async () => {
        throw new Error("offscreen failed");
      });
    }
    vi.stubGlobal("OffscreenCanvas", FailingOffscreenCanvas);
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 100, height: 80, close: vi.fn() })),
    );
    const { mockCanvas } = mockHtmlCanvas();

    const result = await convertBlobToPng(
      new Blob(["jpeg"], { type: "image/jpeg" }),
    );

    expect(mockCanvas.toBlob).toHaveBeenCalled();
    expect(await result.text()).toBe("canvas png");
  });

  it("falls back to OffscreenCanvas when Worker creation is blocked (CSP)", async () => {
    const { convertBlobToPng } = await loadConverter();
    const expected = new Blob(["offscreen png"], { type: "image/png" });
    class FakeOffscreenCanvas {
      constructor(
        public width: number,
        public height: number,
      ) {}
      getContext = vi.fn(() => ({ drawImage: vi.fn() }));
      convertToBlob = vi.fn(async () => expected);
    }
    vi.stubGlobal("OffscreenCanvas", FakeOffscreenCanvas);
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 100, height: 80, close: vi.fn() })),
    );
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:worker"),
      revokeObjectURL: vi.fn(),
    });
    const workerCtor = vi.fn(() => {
      throw new Error("blocked by CSP");
    });
    vi.stubGlobal("Worker", workerCtor);

    const result = await convertBlobToPng(
      new Blob(["jpeg"], { type: "image/jpeg" }),
    );

    expect(workerCtor).toHaveBeenCalledTimes(1);
    expect(result).toBe(expected);
  });
});
