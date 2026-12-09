const GITHUB_AVATAR_HOST = "avatars.githubusercontent.com";

/** GitHub avatars only. user_metadata is display data and can be changed by the user. */
export const safeGithubAvatarUrl = (value: unknown) => {
  if (typeof value !== "string" || value.length > 2000) {
    return null;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== GITHUB_AVATAR_HOST) {
      return null;
    }
    if (url.username || url.password) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
};

/** One visible line, so a stored name or title cannot spoof a confirmation dialog. */
export const singleLineLabel = (value: string, fallback: string) => {
  const cleaned = Array.from(value)
    .map((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || code === 127 ? " " : char;
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
};
