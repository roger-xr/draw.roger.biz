import { FONT_FAMILY } from "@excalidraw/common";

import { describeGoogleFont } from "@excalidraw/excalidraw/fonts/googleFonts";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import {
  cloudDocument,
  cloudImageNote,
  collectDrawingFonts,
  sameUpdatedAt,
  sceneHasUnsavedImages,
  serializeDrawingScene,
} from "./drawingScene";

describe("drawing scene", () => {
  it("keeps google font names and drops image bytes", () => {
    const family = describeGoogleFont("Roboto");
    const elements = [
      {
        type: "text",
        isDeleted: false,
        fontFamily: family,
        customData: { googleFont: "Roboto" },
      },
      {
        type: "text",
        isDeleted: false,
        fontFamily: FONT_FAMILY.Nunito,
      },
      {
        type: "image",
        isDeleted: false,
        fileId: "file-1",
      },
    ] as unknown as ExcalidrawElement[];

    expect(collectDrawingFonts(elements).googleFonts).toEqual(["Roboto"]);
    expect(sceneHasUnsavedImages(elements)).toBe(true);

    const scene = serializeDrawingScene(
      elements,
      {},
      {
        "file-1": {
          mimeType: "image/png",
          id: "file-1" as any,
          dataURL: "data:image/png;base64,aaaa" as any,
          created: 1,
        },
      },
    );
    expect(scene.files).toBeUndefined();
    expect(scene.elements).toHaveLength(3);
  });

  it("ignores image status churn and equivalent timestamps", () => {
    const base = {
      type: "image",
      isDeleted: false,
      fileId: "file-1",
      x: 10,
    } as unknown as ExcalidrawElement;
    const pending = cloudDocument(
      [{ ...base, status: "pending", versionNonce: 1 } as ExcalidrawElement],
      {},
      {},
    );
    const saved = cloudDocument(
      [{ ...base, status: "saved", versionNonce: 2 } as ExcalidrawElement],
      {},
      {},
    );
    expect(saved.json).toBe(pending.json);
    expect(saved.json).not.toContain("base64");
    const embedded = cloudDocument(
      [
        {
          ...base,
          dataURL: "data:image/png;base64,aaaa",
        } as unknown as ExcalidrawElement,
      ],
      {},
      {
        "file-1": {
          mimeType: "image/png",
          id: "file-1" as never,
          dataURL: "data:image/png;base64,bbbb" as never,
          created: 1,
        },
      },
    );
    expect(embedded.json).not.toContain("base64");
    expect(
      sameUpdatedAt(
        "2026-12-09T18:00:00.000Z",
        "2026-12-09T18:00:00.000+00:00",
      ),
    ).toBe(true);
    expect(
      sameUpdatedAt(
        "2026-12-10T17:04:12.123456+00",
        "2026-12-10T17:04:12.123456+00:00",
      ),
    ).toBe(true);
    expect(cloudImageNote("Guardado", true)).toBe("imágenes locales");
    expect(cloudImageNote("Error", true)).toBeNull();
  });
});
