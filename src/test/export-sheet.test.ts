import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockRender, mockPdfConstructor, mockAddImage, mockAddPage, mockSave } = vi.hoisted(() => ({
  mockRender: vi.fn(),
  mockPdfConstructor: vi.fn(),
  mockAddImage: vi.fn(),
  mockAddPage: vi.fn(),
  mockSave: vi.fn(),
}));

vi.mock("html2canvas-pro", () => ({
  default: mockRender,
}));

vi.mock("jspdf", () => ({
  jsPDF: class {
    internal = {
      pageSize: {
        getWidth: () => 210,
        getHeight: () => 297,
      },
    };

    constructor(options: unknown) {
      mockPdfConstructor(options);
    }

    addImage(...args: unknown[]) {
      mockAddImage(...args);
    }

    addPage() {
      mockAddPage();
    }

    save(fileName: string) {
      mockSave(fileName);
    }
  },
}));

import { exportSheetAsImage, exportSheetAsPdf } from "@/lib/export-sheet";

const renderedCanvas = {
  width: 1720,
  height: 1000,
  toBlob: (callback: BlobCallback) => callback(new Blob(["image"], { type: "image/png" })),
  toDataURL: () => "data:image/png;base64,export",
} as unknown as HTMLCanvasElement;

describe("service sheet exports", () => {
  let objectUrlDescriptor: PropertyDescriptor | undefined;
  let downloadedFile: { href: string; name: string } | null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRender.mockResolvedValue(renderedCanvas);
    downloadedFile = null;
    objectUrlDescriptor = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:service-sheet"),
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloadedFile = { href: this.href, name: this.download };
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (objectUrlDescriptor) {
      Object.defineProperty(URL, "createObjectURL", objectUrlDescriptor);
    } else {
      Reflect.deleteProperty(URL, "createObjectURL");
    }
  });

  it("uses the OKLCH-capable renderer and removes viewer-only controls from PNGs", async () => {
    const sheet = document.createElement("section");
    await exportSheetAsImage(sheet, "Lista.png");

    expect(mockRender).toHaveBeenCalledWith(
      sheet,
      expect.objectContaining({
        backgroundColor: "#ffffff",
        scale: 2,
        useCORS: true,
        width: 960,
      }),
    );
    const options = mockRender.mock.calls[0]?.[1] as {
      onclone: (document: Document, element: HTMLElement) => void;
    };
    const clonedDocument = document.implementation.createHTMLDocument("export");
    const clonedSheet = clonedDocument.createElement("section");
    clonedSheet.style.zoom = "0.5";
    const lyricsButton = clonedDocument.createElement("button");
    lyricsButton.className = "song-lyrics";
    clonedSheet.append(lyricsButton);
    options.onclone(clonedDocument, clonedSheet);

    expect(clonedSheet.style.zoom).toBe("1");
    expect(clonedSheet.querySelector(".song-lyrics")).not.toBeInTheDocument();
    const captureStyles = clonedDocument.head.querySelector("style")?.textContent;
    expect(captureStyles).toContain("animation: none !important");
    expect(captureStyles).toContain("31.2% 1fr");
    expect(downloadedFile).toEqual({ href: "blob:service-sheet", name: "Lista.png" });
  });

  it("exports the rendered sheet as a single-page A4 PDF", async () => {
    await exportSheetAsPdf(document.createElement("section"), "Lista.pdf");

    expect(mockPdfConstructor).toHaveBeenCalledWith({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });
    expect(mockAddImage).toHaveBeenCalledWith(
      "data:image/png;base64,export",
      "PNG",
      0,
      0,
      210,
      expect.closeTo((1000 / 1720) * 210),
    );
    expect(mockAddPage).not.toHaveBeenCalled();
    expect(mockSave).toHaveBeenCalledWith("Lista.pdf");
  });
});
