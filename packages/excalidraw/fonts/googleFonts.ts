import {
  getRegisteredGoogleFontFamily,
  googleFontFamilyId,
  registerGoogleFontFamily,
} from "@excalidraw/common";

import googleFontCatalog from "./googleFontCatalog.json";

/**
 * Vendored Google Fonts family names. The browser never fetches the catalog,
 * and a family is loaded only when its name is in this list. The stylesheet
 * URL is always `https://fonts.googleapis.com/css2?family=<encoded name>`.
 */

const GOOGLE_FONTS_STYLESHEET = "https://fonts.googleapis.com/css2";

const STORAGE_KEY = "excalidraw-google-fonts";

const MAX_PERSISTED = 80;

const MAX_SEARCH_RESULTS = 30;

const FAMILIES: readonly string[] = googleFontCatalog;

export const GOOGLE_FONT_FAMILIES: readonly string[] = [...FAMILIES].sort(
  (a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }),
);

const ALLOWED = new Set(FAMILIES);

const INDEXED = FAMILIES.map((name) => ({
  name,
  lower: name.toLowerCase(),
}));

const localStore = (): Storage | null => {
  try {
    if (typeof localStorage === "undefined") {
      return null;
    }
    return localStorage;
  } catch {
    return null;
  }
};

const readPersisted = (store: Storage): string[] => {
  try {
    const parsed = JSON.parse(store.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (name): name is string => typeof name === "string" && ALLOWED.has(name),
    );
  } catch {
    return [];
  }
};

export const isAllowedGoogleFont = (name: string) => ALLOWED.has(name);

/** Register a catalog family so `getFontFamilyString` can resolve its id. */
export const describeGoogleFont = (name: string): number | null => {
  if (!ALLOWED.has(name)) {
    return null;
  }
  return registerGoogleFontFamily(name);
};

const jetBrainsMonoFontFamily = describeGoogleFont("JetBrains Mono");
if (jetBrainsMonoFontFamily == null) {
  throw new Error("JetBrains Mono is missing from the font catalog");
}

/** Third default favorite. Registered up front so its id is stable. */
export const JETBRAINS_MONO_FONT_FAMILY: number = jetBrainsMonoFontFamily;

export const persistGoogleFont = (name: string) => {
  if (describeGoogleFont(name) == null) {
    return;
  }
  const store = localStore();
  if (!store) {
    return;
  }
  try {
    const next = [
      name,
      ...readPersisted(store).filter((saved) => saved !== name),
    ].slice(0, MAX_PERSISTED);
    store.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota / private-mode failures; the in-memory registry still works
  }
};

export const hydrateGoogleFonts = () => {
  const store = localStore();
  if (!store) {
    return;
  }
  for (const name of readPersisted(store)) {
    registerGoogleFontFamily(name);
  }
};

hydrateGoogleFonts();

/**
 * A scene file stores the family id plus `customData.googleFont`. Trust the
 * name only when it is in the catalog and hashes to that id.
 */
export const adoptGoogleFontFromCustomData = (
  fontFamily: number,
  customData: { googleFont?: unknown } | null | undefined,
) => {
  const name = customData?.googleFont;
  if (typeof name !== "string" || !ALLOWED.has(name)) {
    return;
  }
  if (googleFontFamilyId(name) !== fontFamily) {
    return;
  }
  registerGoogleFontFamily(name);
  persistGoogleFont(name);
};

export const searchGoogleFonts = (query: string): string[] => {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return [];
  }
  const exact: string[] = [];
  const prefix: string[] = [];
  const word: string[] = [];
  const contains: string[] = [];
  for (const { name, lower } of INDEXED) {
    if (lower === normalized) {
      exact.push(name);
    } else if (lower.startsWith(normalized)) {
      prefix.push(name);
    } else if (lower.split(" ").some((part) => part.startsWith(normalized))) {
      word.push(name);
    } else if (lower.includes(normalized)) {
      contains.push(name);
    }
  }
  return [...exact, ...prefix, ...word, ...contains].slice(
    0,
    MAX_SEARCH_RESULTS,
  );
};

export const googleFontStylesheetUrl = (name: string): string | null => {
  if (describeGoogleFont(name) == null) {
    return null;
  }
  const family = encodeURIComponent(name).replace(/%20/g, "+");
  return `${GOOGLE_FONTS_STYLESHEET}?family=${family}&display=swap`;
};

export const ensureGoogleFont = (
  name: string,
  ownerDocument: Document,
): Promise<void> => {
  const href = googleFontStylesheetUrl(name);
  if (!href) {
    return Promise.resolve();
  }
  const id = `excalidraw-google-font-${googleFontFamilyId(name)}`;
  const existing = ownerDocument.getElementById(id);
  if (existing) {
    if (
      existing.dataset.state === "loaded" ||
      existing.dataset.state === "error"
    ) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => resolve(), { once: true });
    });
  }
  return new Promise((resolve) => {
    const link = ownerDocument.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.state = "loading";
    const finish = (state: "loaded" | "error") => {
      link.dataset.state = state;
      resolve();
    };
    link.addEventListener("load", () => finish("loaded"), { once: true });
    link.addEventListener("error", () => finish("error"), { once: true });
    ownerDocument.head.appendChild(link);
  });
};

export const ensureGoogleFontFamilies = (
  fontFamilies: readonly number[],
  ownerDocument: Document | null | undefined,
) => {
  if (!ownerDocument) {
    return;
  }
  for (const fontFamily of fontFamilies) {
    const name = getRegisteredGoogleFontFamily(fontFamily);
    if (name) {
      ensureGoogleFont(name, ownerDocument);
    }
  }
};

export const googleFontImportRule = (fontFamily: number): string | null => {
  const name = getRegisteredGoogleFontFamily(fontFamily);
  if (!name) {
    return null;
  }
  const href = googleFontStylesheetUrl(name);
  if (!href) {
    return null;
  }
  return `@import url("${href}");`;
};
