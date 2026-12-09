import { useEffect, useState } from "react";

import { Dialog } from "@excalidraw/excalidraw/components/Dialog";

import { singleLineLabel } from "../data/profile";

import "./Cloud.scss";

import type { DrawingSummary } from "../data/drawingsApi";

const formatUpdated = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
};

export const DrawingsDialog = ({
  drawings,
  error,
  onClose,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
}: {
  drawings: readonly DrawingSummary[];
  error: string | null;
  onClose: () => void;
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    setEditingId(null);
  }, [drawings]);

  return (
    <Dialog title="Mis dibujos" onCloseRequest={onClose} size="regular">
      <div className="cloud-drawings">
        <p className="cloud-drawings__note">Ctrl/Cmd + Shift + O</p>
        {error && <p className="cloud-drawings__note">{error}</p>}
        {!drawings.length && !error && (
          <p className="cloud-drawings__empty">Todavía no hay dibujos.</p>
        )}
        {drawings.map((drawing) => (
          <div className="cloud-drawings__row" key={drawing.id}>
            {editingId === drawing.id ? (
              <input
                className="cloud-drawings__title"
                value={draft}
                autoFocus
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    onRename(drawing.id, draft.trim() || drawing.title);
                    setEditingId(null);
                  }
                }}
                onBlur={() => {
                  onRename(drawing.id, draft.trim() || drawing.title);
                  setEditingId(null);
                }}
              />
            ) : (
              <button
                type="button"
                className="cloud-drawings__title"
                onClick={() => onOpen(drawing.id)}
              >
                {drawing.title || "Untitled"}
              </button>
            )}
            <span className="cloud-drawings__meta">
              {formatUpdated(drawing.updated_at)}
            </span>
            <div className="cloud-drawings__actions">
              <button
                type="button"
                onClick={() => {
                  setDraft(drawing.title);
                  setEditingId(drawing.id);
                }}
              >
                Renombrar
              </button>
              <button type="button" onClick={() => onDuplicate(drawing.id)}>
                Duplicar
              </button>
              <button
                type="button"
                onClick={(event) => {
                  const view = event.currentTarget.ownerDocument.defaultView;
                  if (
                    view?.confirm(
                      `¿Borrar «${singleLineLabel(
                        drawing.title,
                        "Untitled",
                      )}»?`,
                    )
                  ) {
                    onDelete(drawing.id);
                  }
                }}
              >
                Borrar
              </button>
            </div>
          </div>
        ))}
      </div>
    </Dialog>
  );
};
