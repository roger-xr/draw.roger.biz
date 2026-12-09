import { useCallback, useEffect, useState } from "react";

import { readAuthCallbackError, stripAuthCallbackError } from "./authCallback";
import { getSupabase, isSupabaseConfigured } from "./supabaseClient";

import type { Session } from "@supabase/supabase-js";

export const useSupabaseAuth = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [unauthorized, setUnauthorized] = useState(false);
  const [configError, setConfigError] = useState(false);

  useEffect(() => {
    const callbackError = readAuthCallbackError(window.location.href);
    if (callbackError) {
      setUnauthorized(true);
      window.history.replaceState(
        null,
        "",
        stripAuthCallbackError(window.location.href),
      );
    }

    const supabase = getSupabase();
    if (!supabase) {
      setReady(true);
      return;
    }

    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) {
        return;
      }
      setSession(data.session ?? null);
      setReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async () => {
    setConfigError(false);
    const supabase = getSupabase();
    if (!supabase) {
      setConfigError(true);
      return;
    }
    const { location } = window;
    await supabase.auth.signInWithOAuth({
      provider: "github",
      options: {
        redirectTo: `${location.origin}${location.pathname}`,
      },
    });
  }, []);

  const signOut = useCallback(async () => {
    await getSupabase()?.auth.signOut();
  }, []);

  return {
    session,
    ready,
    unauthorized,
    configError,
    configured: isSupabaseConfigured(),
    signIn,
    signOut,
    dismissUnauthorized: () => setUnauthorized(false),
    dismissConfigError: () => setConfigError(false),
  };
};
