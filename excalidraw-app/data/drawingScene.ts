import { getRegisteredGoogleFontFamily } from "@excalidraw/common";

import { isImageElement } from "@excalidraw/element";

import { serializeAsJSON } from "@excalidraw/excalidraw/data/json";

import { describeGoogleFont } from "@excalidraw/excalidraw/fonts/googleFonts";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";

export type DrawingFonts = {
  googleFonts: string[];
};

const CLOUD_VOLATILE_KEYS = [
  "version",
  "versionNonce",
  "updated",
  "status",
] as const;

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

/** Scene JSON for cloud save. Ignores image bookkeeping that changes without an edit. */
export const cloudDocument = (
  elements: readonly ExcalidrawElement[],
  appState: Partial<AppState>,
  files: BinaryFiles,
) => {
  const scene = serializeDrawingScene(elements, appState, files);
  if (Array.isArray(scene.elements)) {
    scene.elements = scene.elements.map((element: Record<string, unknown>) => {
      if (!element || typeof element !== "object") {
        return element;
      }
      const copy = { ...element };
      for (const key of CLOUD_VOLATILE_KEYS) {
        delete copy[key];
      }
      return copy;
    });
  }
  const fonts = collectDrawingFonts(elements);
  return { scene, fonts, json: JSON.stringify({ scene, fonts }) };
};

export const sameUpdatedAt = (left: string | null, right: string | null) => {
  if (left === right) {
    return true;
  }
  if (!left || !right) {
    return false;
  }
  const leftTime = Date.parse(left);
  const rightTime = Date.parse(right);
  return !Number.isNaN(leftTime) && leftTime === rightTime;
};

export const sceneHasUnsavedImages = (elements: readonly ExcalidrawElement[]) =>
  elements.some((element) => !element.isDeleted && isImageElement(element));
