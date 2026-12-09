import type { Session, SupabaseClient } from "@supabase/supabase-js";

import type { DrawingFonts } from "./drawingScene";

export type DrawingSummary = {
  id: string;
  title: string;
  updated_at: string;
};

export type DrawingRecord = DrawingSummary & {
  scene: {
    elements?: unknown;
    appState?: unknown;
  };
  fonts: DrawingFonts | null;
};

const TABLE = "drawings";

export const listDrawings = async (client: SupabaseClient) => {
  const { data, error } = await client
    .from(TABLE)
    .select("id, title, updated_at")
    .order("updated_at", { ascending: false });
  if (error) {
    throw error;
  }
  return (data ?? []) as DrawingSummary[];
};

export const fetchDrawing = async (client: SupabaseClient, id: string) => {
  const { data, error } = await client
    .from(TABLE)
    .select("id, title, scene, fonts, updated_at")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data as DrawingRecord | null;
};

export const fetchDrawingUpdatedAt = async (
  client: SupabaseClient,
  id: string,
) => {
  const { data, error } = await client
    .from(TABLE)
    .select("updated_at")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return (data?.updated_at as string | undefined) ?? null;
};

export const insertDrawing = async (
  client: SupabaseClient,
  session: Session,
  input: { title: string; scene: unknown; fonts: DrawingFonts },
) => {
  const { data, error } = await client
    .from(TABLE)
    .insert({
      user_id: session.user.id,
      title: input.title,
      scene: input.scene,
      fonts: input.fonts,
    })
    .select("id, updated_at")
    .single();
  if (error) {
    throw error;
  }
  return data as { id: string; updated_at: string };
};

export const updateDrawing = async (
  client: SupabaseClient,
  id: string,
  input: { title: string; scene: unknown; fonts: DrawingFonts },
) => {
  const { data, error } = await client
    .from(TABLE)
    .update({
      title: input.title,
      scene: input.scene,
      fonts: input.fonts,
    })
    .eq("id", id)
    .select("updated_at")
    .single();
  if (error) {
    throw error;
  }
  return data as { updated_at: string };
};

export const renameDrawing = async (
  client: SupabaseClient,
  id: string,
  title: string,
) => {
  const { data, error } = await client
    .from(TABLE)
    .update({ title })
    .eq("id", id)
    .select("updated_at")
    .single();
  if (error) {
    throw error;
  }
  return data.updated_at as string;
};

export const deleteDrawing = async (client: SupabaseClient, id: string) => {
  const { error } = await client.from(TABLE).delete().eq("id", id);
  if (error) {
    throw error;
  }
};
