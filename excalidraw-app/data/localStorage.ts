import { FONT_FAMILY } from "@excalidraw/common";

import {
  clearAppStateForLocalStorage,
  getDefaultAppState,
} from "@excalidraw/excalidraw/appState";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { AppState } from "@excalidraw/excalidraw/types";

import { STORAGE_KEYS } from "../app_constants";

// One-time: sessions that only had the old default (Excalifont) and never
// picked a font start on Nunito. A later choice of Excalifont stays put.
const DEFAULT_FONT_MIGRATION_KEY = "excalidraw-default-font-nunito";

type LocalAppState = ReturnType<typeof getDefaultAppState>;

const migrateSavedDefaultFont = (
  appState: LocalAppState,
  savedState: string,
): LocalAppState => {
  try {
    if (localStorage.getItem(DEFAULT_FONT_MIGRATION_KEY)) {
      return appState;
    }
    if (
      appState.currentItemFontFamily === FONT_FAMILY.Excalifont &&
      appState.fontTopPicks == null
    ) {
      const saved = JSON.parse(savedState) as Partial<AppState>;
      saved.currentItemFontFamily = FONT_FAMILY.Nunito;
      localStorage.setItem(
        STORAGE_KEYS.LOCAL_STORAGE_APP_STATE,
        JSON.stringify(saved),
      );
      appState = {
        ...appState,
        currentItemFontFamily: FONT_FAMILY.Nunito,
      };
    }
    localStorage.setItem(DEFAULT_FONT_MIGRATION_KEY, "1");
  } catch (error: any) {
    console.error(error);
  }
  return appState;
};

export const saveUsernameToLocalStorage = (username: string) => {
  try {
    localStorage.setItem(
      STORAGE_KEYS.LOCAL_STORAGE_COLLAB,
      JSON.stringify({ username }),
    );
  } catch (error: any) {
    // Unable to access window.localStorage
    console.error(error);
  }
};

export const importUsernameFromLocalStorage = (): string | null => {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_COLLAB);
    if (data) {
      return JSON.parse(data).username;
    }
  } catch (error: any) {
    // Unable to access localStorage
    console.error(error);
  }

  return null;
};

export const importFromLocalStorage = () => {
  let savedElements = null;
  let savedState = null;

  try {
    savedElements = localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS);
    savedState = localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_APP_STATE);
  } catch (error: any) {
    // Unable to access localStorage
    console.error(error);
  }

  let elements: ExcalidrawElement[] = [];
  if (savedElements) {
    try {
      elements = JSON.parse(savedElements);
    } catch (error: any) {
      console.error(error);
      // Do nothing because elements array is already empty
    }
  }

  let appState = null;
  if (savedState) {
    try {
      appState = migrateSavedDefaultFont(
        {
          ...getDefaultAppState(),
          ...clearAppStateForLocalStorage(
            JSON.parse(savedState) as Partial<AppState>,
          ),
        },
        savedState,
      );
    } catch (error: any) {
      console.error(error);
      // Do nothing because appState is already null
    }
  }
  try {
    if (!localStorage.getItem(DEFAULT_FONT_MIGRATION_KEY)) {
      localStorage.setItem(DEFAULT_FONT_MIGRATION_KEY, "1");
    }
  } catch (error: any) {
    console.error(error);
  }

  return { elements, appState };
};

export const getElementsStorageSize = () => {
  try {
    const elements = localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS);
    const elementsSize = elements?.length || 0;
    return elementsSize;
  } catch (error: any) {
    console.error(error);
    return 0;
  }
};

export const getTotalStorageSize = () => {
  try {
    const appState = localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_APP_STATE);
    const collab = localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_COLLAB);

    const appStateSize = appState?.length || 0;
    const collabSize = collab?.length || 0;

    return appStateSize + collabSize + getElementsStorageSize();
  } catch (error: any) {
    console.error(error);
    return 0;
  }
};
