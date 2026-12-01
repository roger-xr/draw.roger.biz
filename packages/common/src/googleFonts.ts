/**
 * Runtime registry of Google fonts this document has opted into.
 *
 * Family ids are a stable hash of the family name (see `googleFontFamilyId`)
 * so a scene can store the id the same way it stores built-in font ids.
 * Names enter the registry only after the caller has checked them against
 * the vendored catalog.
 */

const namesById = new Map<number, string>();

const SAFE_GOOGLE_FONT_FAMILY = /^[\p{L}\p{N}]+(?: [\p{L}\p{N}]+)*$/u;

export const googleFontFamilyId = (name: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < name.length; i++) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let hash2 = 2166136261;
  for (let i = name.length - 1; i >= 0; i--) {
    hash2 ^= name.charCodeAt(i);
    hash2 = Math.imul(hash2, 16777619);
  }
  const mixed = ((hash >>> 0) ^ (hash2 >>> 0)) >>> 0;
  return 100_000 + (mixed % 2_000_000_000);
};

export const registerGoogleFontFamily = (name: string): number | null => {
  if (name.length > 80 || !SAFE_GOOGLE_FONT_FAMILY.test(name)) {
    return null;
  }
  const id = googleFontFamilyId(name);
  const existing = namesById.get(id);
  if (existing && existing !== name) {
    return null;
  }
  namesById.set(id, name);
  return id;
};

export const getRegisteredGoogleFontFamily = (
  fontFamily: number,
): string | undefined => namesById.get(fontFamily);

/** Keep `customData.googleFont` aligned with the family actually in use. */
export const googleFontCustomData = (
  customData: Record<string, any> | undefined,
  fontFamily: number,
): Record<string, any> | undefined => {
  const name = getRegisteredGoogleFontFamily(fontFamily);
  if (name) {
    if (customData?.googleFont === name) {
      return customData;
    }
    return { ...customData, googleFont: name };
  }
  if (!customData || !("googleFont" in customData)) {
    return customData;
  }
  const { googleFont: _removed, ...rest } = customData;
  return Object.keys(rest).length ? rest : {};
};
