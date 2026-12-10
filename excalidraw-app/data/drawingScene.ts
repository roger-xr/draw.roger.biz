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
  delete scene.files;
  if (Array.isArray(scene.elements)) {
    scene.elements = scene.elements.map((element: Record<string, unknown>) => {
      if (!element || typeof element !== "object") {
        return element;
      }
      const copy = { ...element };
      for (const key of CLOUD_VOLATILE_KEYS) {
        delete copy[key];
      }
      // Image bytes stay on this device. A data URL must not fail the cloud save.
      delete copy.dataURL;
      return copy;
    });
  }
  const fonts = collectDrawingFonts(elements);
  return { scene, fonts, json: JSON.stringify({ scene, fonts }) };
};

const parseTimestamp = (value: string) => {
  const direct = Date.parse(value);
  if (!Number.isNaN(direct)) {
    return direct;
  }
  // Postgres can return a short offset (`+00`) that Date.parse rejects after `T`.
  return Date.parse(
    value
      .trim()
      .replace(" ", "T")
      .replace(/([+-]\d{2})$/, "$1:00"),
  );
};

export const sameUpdatedAt = (left: string | null, right: string | null) => {
  if (left === right) {
    return true;
  }
  if (!left || !right) {
    return false;
  }
  const leftTime = parseTimestamp(left);
  const rightTime = parseTimestamp(right);
  return !Number.isNaN(leftTime) && leftTime === rightTime;
};

/** Image warning is separate from a failed save, so it never reads as the error. */
export const cloudImageNote = (
  saveLabel: "Guardando" | "Guardado" | "Error" | null,
  hasImages: boolean,
) => (hasImages && saveLabel !== "Error" ? "imágenes locales" : null);

export const sceneHasUnsavedImages = (elements: readonly ExcalidrawElement[]) =>
  elements.some((element) => !element.isDeleted && isImageElement(element));
