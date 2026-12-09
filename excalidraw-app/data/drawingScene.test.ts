import { FONT_FAMILY } from "@excalidraw/common";

import { describeGoogleFont } from "@excalidraw/excalidraw/fonts/googleFonts";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import {
  collectDrawingFonts,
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
});
