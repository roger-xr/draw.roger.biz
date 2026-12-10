import { useEffect, useRef, useState } from "react";

import { Button } from "@excalidraw/excalidraw/components/Button";

import { cloudImageNote } from "../data/drawingScene";
import { safeGithubAvatarUrl, singleLineLabel } from "../data/profile";

import "./Cloud.scss";

import type { Session } from "@supabase/supabase-js";

const avatarUrl = (session: Session) =>
  safeGithubAvatarUrl(session.user.user_metadata?.avatar_url);

const displayName = (session: Session) => {
  const metadata = session.user.user_metadata;
  const name = metadata?.user_name || metadata?.name || metadata?.full_name;
  return singleLineLabel(typeof name === "string" ? name : "", "GitHub");
};

export const CloudControls = ({
  session,
  saveLabel,
  saveDetail,
  imageNotice,
  onSignIn,
  onSignOut,
  onOpenDrawings,
}: {
  session: Session | null;
  saveLabel: "Guardando" | "Guardado" | "Error" | null;
  saveDetail: string;
  imageNotice: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenDrawings: () => void;
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const ownerDocument = rootRef.current?.ownerDocument;
    if (!ownerDocument) {
      return;
    }
    ownerDocument.addEventListener("pointerdown", onPointerDown);
    return () =>
      ownerDocument.removeEventListener("pointerdown", onPointerDown);
  }, [menuOpen]);

  if (!session) {
    return (
      <Button
        className="collab-button cloud-login-button"
        onSelect={onSignIn}
        title="Log in"
      >
        Log in
      </Button>
    );
  }

  const avatar = avatarUrl(session);
  const name = displayName(session);

  return (
    <div className="cloud-auth" ref={rootRef}>
      {saveLabel && (
        <span
          className="cloud-save-status"
          data-state={saveLabel === "Error" ? "error" : "saved"}
          title={saveLabel === "Error" ? saveDetail || undefined : undefined}
        >
          {saveLabel}
        </span>
      )}
      {cloudImageNote(saveLabel, imageNotice) && (
        <span
          className="cloud-save-status"
          title="Las imágenes aún no se guardan en la nube"
        >
          imágenes locales
        </span>
      )}
      <button
        type="button"
        className="cloud-user-button"
        title={name}
        aria-label={name}
        onClick={() => setMenuOpen((open) => !open)}
      >
        {avatar ? (
          <img src={avatar} alt="" referrerPolicy="no-referrer" />
        ) : (
          name.slice(0, 1).toUpperCase()
        )}
      </button>
      {menuOpen && (
        <div className="cloud-user-menu" role="menu">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onOpenDrawings();
            }}
          >
            Mis dibujos
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              void onSignOut();
            }}
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
};
