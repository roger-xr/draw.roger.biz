import { getRegisteredGoogleFontFamily } from "@excalidraw/common";

import { isImageElement } from "@excalidraw/element";

import { serializeAsJSON } from "@excalidraw/excalidraw/data/json";

import { describeGoogleFont } from "@excalidraw/excalidraw/fonts/googleFonts";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";

export type DrawingFonts = {
  googleFonts: string[];
};

export const serializeDrawingScene = (
  elements: readonly ExcalidrawElement[],
  appState: Partial<AppState>,
  files: BinaryFiles,
) => JSON.parse(serializeAsJSON(elements, appState, files, "database"));

export const collectDrawingFonts = (
  elements: readonly ExcalidrawElement[],
): DrawingFonts => {
  const names = new Set<string>();
  for (const element of elements) {
    if (element.isDeleted || element.type !== "text") {
      continue;
    }
    const stored = element.customData?.googleFont;
    const name =
      typeof stored === "string"
        ? stored
        : getRegisteredGoogleFontFamily(element.fontFamily);
    if (name && describeGoogleFont(name) != null) {
      names.add(name);
    }
  }
  return { googleFonts: [...names].sort() };
};

export const sceneHasUnsavedImages = (elements: readonly ExcalidrawElement[]) =>
  elements.some((element) => !element.isDeleted && isImageElement(element));
