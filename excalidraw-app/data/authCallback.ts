export type AuthCallbackError = {
  error: string;
  errorCode: string | null;
  description: string | null;
};

const AUTH_ERROR_KEYS = ["error", "error_description", "error_code"] as const;

const readParams = (href: string) => {
  const url = new URL(href);
  const hash = new URLSearchParams(
    url.hash.startsWith("#") ? url.hash.slice(1) : "",
  );
  const pick = (key: string) => url.searchParams.get(key) || hash.get(key);
  return { url, hash, pick };
};

/**
 * Supabase Auth redirects a rejected OAuth signup back to `redirectTo`
 * with `error`, `error_code` and `error_description` in the query string.
 * The same keys can also arrive in the hash. supabase-js 2.120 treats any
 * of those keys as a failed implicit callback and does not create a session.
 */
export const readAuthCallbackError = (
  href: string,
): AuthCallbackError | null => {
  const { pick } = readParams(href);
  const error = pick("error");
  const description = pick("error_description");
  const errorCode = pick("error_code");
  if (!error && !description && !errorCode) {
    return null;
  }
  return {
    error: error || "server_error",
    errorCode,
    description,
  };
};

export const stripAuthCallbackError = (href: string) => {
  const { url, hash } = readParams(href);
  for (const key of AUTH_ERROR_KEYS) {
    url.searchParams.delete(key);
    hash.delete(key);
  }
  const nextHash = hash.toString();
  url.hash = nextHash ? `#${nextHash}` : "";
  return url.toString();
};
