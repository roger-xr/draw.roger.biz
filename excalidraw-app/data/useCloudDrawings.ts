import { useCallback, useEffect, useRef, useState } from "react";

import { CaptureUpdateAction } from "@excalidraw/element";

import { restoreAppState, restoreElements } from "@excalidraw/excalidraw";

import {
  ensureGoogleFont,
  persistGoogleFont,
} from "@excalidraw/excalidraw/fonts/googleFonts";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type {
  AppState,
  BinaryFiles,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import {
  deleteDrawing,
  fetchDrawing,
  fetchDrawingUpdatedAt,
  insertDrawing,
  listDrawings,
  renameDrawing,
  updateDrawing,
  type DrawingSummary,
} from "./drawingsApi";
import {
  cloudDocument,
  sameUpdatedAt,
  sceneHasUnsavedImages,
  type DrawingFonts,
} from "./drawingScene";
import { getSupabase } from "./supabaseClient";

import type { Session } from "@supabase/supabase-js";

const CURRENT_DRAWING_KEY = "excalidraw-cloud-drawing";
const SAVE_DELAY_MS = 3000;
const MAX_SAVE_CHARS = 2_000_000;

const describeSaveError = (error: unknown) => {
  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message)
      : "";
  const cleaned = message.replace(/\s+/g, " ").trim();
  return cleaned ? cleaned.slice(0, 140) : "No se pudo guardar";
};

const errorCode = (error: unknown) =>
  error && typeof error === "object" && "code" in error
    ? String((error as { code: unknown }).code)
    : "";

export type CloudSaveLabel = "Guardando" | "Guardado" | "Error" | null;

type CurrentDrawing = {
  id: string;
  title: string;
  updatedAt: string | null;
};

const preloadFonts = async (
  fonts: DrawingFonts | null,
  ownerDocument: Document,
) => {
  const names = (fonts?.googleFonts ?? []).filter(
    (name) => typeof name === "string",
  );
  await Promise.all(
    names.map(async (name) => {
      persistGoogleFont(name);
      await ensureGoogleFont(name, ownerDocument);
    }),
  );
};

export const useCloudDrawings = (
  excalidrawAPI: ExcalidrawImperativeAPI | null,
  session: Session | null,
  authReady: boolean,
  ownerDocument: Document | null,
) => {
  const [saveLabel, setSaveLabel] = useState<CloudSaveLabel>(null);
  const [saveDetail, setSaveDetail] = useState("");
  const [imageNotice, setImageNotice] = useState(false);
  const [drawingsOpen, setDrawingsOpen] = useState(false);
  const [drawings, setDrawings] = useState<DrawingSummary[]>([]);
  const [drawingsError, setDrawingsError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  const currentRef = useRef<CurrentDrawing | null>(null);
  const readyRef = useRef(false);
  const timerRef = useRef<number>(0);
  const payloadRef = useRef("");
  const failedRef = useRef("");
  const autoRetryRef = useRef(false);
  const savingRef = useRef(false);
  const queuedRef = useRef(false);
  const conflictRef = useRef(false);
  const scheduleSaveRef = useRef<() => void>(() => {});
  const latestRef = useRef<{
    elements: readonly ExcalidrawElement[];
    appState: AppState;
    files: BinaryFiles;
  } | null>(null);
  const apiRef = useRef(excalidrawAPI);
  apiRef.current = excalidrawAPI;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const viewRef = useRef<Window | null>(ownerDocument?.defaultView ?? null);
  viewRef.current = ownerDocument?.defaultView ?? null;

  const refreshList = useCallback(async () => {
    const client = getSupabase();
    if (!client || !sessionRef.current) {
      return;
    }
    try {
      setDrawings(await listDrawings(client));
      setDrawingsError(null);
    } catch (error) {
      setDrawingsError(error instanceof Error ? error.message : "Error");
    }
  }, []);

  const applyDrawing = useCallback(
    async (record: {
      id: string;
      title: string;
      updated_at: string;
      scene: { elements?: unknown; appState?: unknown };
      fonts: DrawingFonts | null;
    }) => {
      const api = apiRef.current;
      if (!api) {
        return;
      }
      readyRef.current = false;
      const fontDocument = viewRef.current?.document;
      if (fontDocument) {
        await preloadFonts(record.fonts, fontDocument);
      }
      const elements = restoreElements(
        (record.scene?.elements as readonly ExcalidrawElement[]) ?? [],
        null,
        { repairBindings: true },
      );
      const appState = restoreAppState(
        record.scene?.appState as Partial<AppState>,
        api.getAppState(),
      );
      api.updateScene({
        elements,
        appState,
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      api.history.clear();
      currentRef.current = {
        id: record.id,
        title: record.title || "Untitled",
        updatedAt: record.updated_at,
      };
      localStorage.setItem(CURRENT_DRAWING_KEY, record.id);
      payloadRef.current = cloudDocument(
        elements,
        appState,
        api.getFiles(),
      ).json;
      failedRef.current = "";
      setImageNotice(sceneHasUnsavedImages(elements));
      readyRef.current = true;
    },
    [],
  );

  const saveNow = useCallback(async (force = false) => {
    if (savingRef.current) {
      queuedRef.current = true;
      return;
    }
    if (conflictRef.current && !force) {
      return;
    }

    const client = getSupabase();
    const currentSession = sessionRef.current;
    const latest = latestRef.current;
    if (!client || !currentSession || !latest || !readyRef.current) {
      return;
    }

    const document = cloudDocument(
      latest.elements,
      latest.appState,
      latest.files,
    );
    const payload = document.json;
    if (
      !force &&
      (payload === payloadRef.current || payload === failedRef.current)
    ) {
      return;
    }
    if (payload.length > MAX_SAVE_CHARS) {
      failedRef.current = payload;
      setSaveDetail("La escena es demasiado grande");
      setSaveLabel("Error");
      return;
    }

    savingRef.current = true;
    setImageNotice(sceneHasUnsavedImages(latest.elements));
    setSaveLabel("Guardando");

    try {
      const current = currentRef.current;
      const title = current?.title || "Untitled";
      if (!current) {
        const created = await insertDrawing(client, currentSession, {
          title,
          scene: document.scene,
          fonts: document.fonts,
        });
        currentRef.current = {
          id: created.id,
          title,
          updatedAt: created.updated_at,
        };
        localStorage.setItem(CURRENT_DRAWING_KEY, created.id);
      } else {
        if (!force && current.updatedAt) {
          const remote = await fetchDrawingUpdatedAt(client, current.id);
          if (remote && !sameUpdatedAt(remote, current.updatedAt)) {
            conflictRef.current = true;
            failedRef.current = payload;
            setConflict(true);
            setSaveDetail("");
            setSaveLabel(null);
            return;
          }
        }
        const saved = await updateDrawing(client, current.id, {
          title,
          scene: document.scene,
          fonts: document.fonts,
        });
        current.updatedAt = saved.updated_at;
      }
      payloadRef.current = payload;
      failedRef.current = "";
      conflictRef.current = false;
      setConflict(false);
      setSaveDetail("");
      setSaveLabel("Guardado");
    } catch (error) {
      let failure = error;
      // The stored id no longer matches a row we can update. Save as a new drawing.
      if (errorCode(error) === "PGRST116" && currentRef.current) {
        const title = currentRef.current.title || "Untitled";
        currentRef.current = null;
        localStorage.removeItem(CURRENT_DRAWING_KEY);
        try {
          const created = await insertDrawing(client, currentSession, {
            title,
            scene: document.scene,
            fonts: document.fonts,
          });
          currentRef.current = {
            id: created.id,
            title,
            updatedAt: created.updated_at,
          };
          localStorage.setItem(CURRENT_DRAWING_KEY, created.id);
          payloadRef.current = payload;
          failedRef.current = "";
          conflictRef.current = false;
          setConflict(false);
          setSaveDetail("");
          setSaveLabel("Guardado");
          return;
        } catch (insertError) {
          failure = insertError;
        }
      }
      failedRef.current = payload;
      setSaveDetail(describeSaveError(failure));
      setSaveLabel("Error");
    } finally {
      savingRef.current = false;
      if (queuedRef.current) {
        queuedRef.current = false;
        scheduleSaveRef.current();
      }
    }
  }, []);

  const scheduleSave = useCallback(() => {
    const view = viewRef.current;
    view?.clearTimeout(timerRef.current);
    timerRef.current =
      view?.setTimeout(() => {
        void saveNow(false);
      }, SAVE_DELAY_MS) ?? 0;
  }, [saveNow]);
  scheduleSaveRef.current = scheduleSave;

  const onSceneChange = useCallback(
    (
      elements: readonly ExcalidrawElement[],
      appState: AppState,
      files: BinaryFiles,
    ) => {
      latestRef.current = { elements, appState, files };
      if (!sessionRef.current || !readyRef.current || conflictRef.current) {
        return;
      }
      const payload = cloudDocument(elements, appState, files).json;
      if (payload === payloadRef.current || payload === failedRef.current) {
        return;
      }
      scheduleSave();
    },
    [scheduleSave],
  );

  useEffect(() => {
    if (!authReady) {
      return;
    }
    if (!session) {
      readyRef.current = false;
      currentRef.current = null;
      setSaveLabel(null);
      return;
    }

    let active = true;
    const storedId = localStorage.getItem(CURRENT_DRAWING_KEY);
    const client = getSupabase();
    if (!storedId || !client) {
      const latest = latestRef.current;
      payloadRef.current = latest
        ? cloudDocument(latest.elements, latest.appState, latest.files).json
        : "";
      readyRef.current = true;
      return;
    }

    readyRef.current = false;
    fetchDrawing(client, storedId)
      .then(async (record) => {
        if (!active) {
          return;
        }
        if (!record) {
          localStorage.removeItem(CURRENT_DRAWING_KEY);
          const latest = latestRef.current;
          payloadRef.current = latest
            ? cloudDocument(latest.elements, latest.appState, latest.files).json
            : "";
          readyRef.current = true;
          return;
        }
        await applyDrawing(record);
      })
      .catch((error) => {
        if (active) {
          readyRef.current = true;
          setSaveDetail(describeSaveError(error));
          setSaveLabel("Error");
        }
      });

    return () => {
      active = false;
    };
  }, [authReady, session, applyDrawing]);

  useEffect(() => {
    const view = ownerDocument?.defaultView;
    return () => {
      view?.clearTimeout(timerRef.current);
    };
  }, [ownerDocument]);

  // A failed save used to stay on screen forever. Retry once; a second failure sticks.
  useEffect(() => {
    if (saveLabel !== "Error" || conflictRef.current) {
      return;
    }
    const view = viewRef.current;
    if (!view || !readyRef.current) {
      return;
    }
    if (!currentRef.current && view.localStorage.getItem(CURRENT_DRAWING_KEY)) {
      return;
    }
    const timer = view.setTimeout(() => {
      if (autoRetryRef.current || conflictRef.current) {
        return;
      }
      autoRetryRef.current = true;
      failedRef.current = "";
      void saveNow(false);
    }, 400);
    return () => view.clearTimeout(timer);
  }, [saveLabel, saveNow]);

  useEffect(() => {
    const view = ownerDocument?.defaultView;
    if (!view) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (!sessionRef.current || !event.shiftKey) {
        return;
      }
      if (!(event.metaKey || event.ctrlKey) || event.altKey) {
        return;
      }
      if (event.key.toLowerCase() !== "o") {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) {
        return;
      }
      event.preventDefault();
      setDrawingsOpen(true);
      void refreshList();
    };
    view.addEventListener("keydown", onKeyDown);
    return () => view.removeEventListener("keydown", onKeyDown);
  }, [ownerDocument, refreshList]);

  const openDrawings = useCallback(() => {
    setDrawingsOpen(true);
    void refreshList();
  }, [refreshList]);

  const openDrawing = useCallback(
    async (id: string) => {
      const client = getSupabase();
      if (!client) {
        return;
      }
      const record = await fetchDrawing(client, id);
      if (!record) {
        setDrawingsError("No se encontró el dibujo");
        return;
      }
      await applyDrawing(record);
      setDrawingsOpen(false);
    },
    [applyDrawing],
  );

  const rename = useCallback(
    async (id: string, title: string) => {
      const client = getSupabase();
      if (!client) {
        return;
      }
      const updatedAt = await renameDrawing(client, id, title);
      if (currentRef.current?.id === id) {
        currentRef.current.title = title;
        currentRef.current.updatedAt = updatedAt;
      }
      await refreshList();
    },
    [refreshList],
  );

  const duplicate = useCallback(
    async (id: string) => {
      const client = getSupabase();
      const currentSession = sessionRef.current;
      if (!client || !currentSession) {
        return;
      }
      const record = await fetchDrawing(client, id);
      if (!record) {
        return;
      }
      await insertDrawing(client, currentSession, {
        title: `${record.title || "Untitled"} copy`,
        scene: record.scene,
        fonts: record.fonts ?? { googleFonts: [] },
      });
      await refreshList();
    },
    [refreshList],
  );

  const remove = useCallback(
    async (id: string) => {
      const client = getSupabase();
      if (!client) {
        return;
      }
      await deleteDrawing(client, id);
      if (currentRef.current?.id === id) {
        currentRef.current = null;
        localStorage.removeItem(CURRENT_DRAWING_KEY);
        payloadRef.current = "";
      }
      await refreshList();
    },
    [refreshList],
  );

  return {
    saveLabel,
    saveDetail,
    imageNotice,
    drawingsOpen,
    drawings,
    drawingsError,
    conflict,
    onSceneChange,
    openDrawings,
    closeDrawings: () => setDrawingsOpen(false),
    openDrawing,
    rename,
    duplicate,
    remove,
    overwrite: () => {
      conflictRef.current = false;
      failedRef.current = "";
      setConflict(false);
      void saveNow(true);
    },
    dismissConflict: () => {
      conflictRef.current = false;
      setConflict(false);
    },
  };
};
