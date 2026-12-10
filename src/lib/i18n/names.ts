import type { Lang } from "./I18nProvider";

/**
 * Pick a catalog row's name in the interface language. The backend stores
 * Arabic and French names only, so English shows the French name (the
 * institution's own official spelling), never a machine translation.
 */
export const nameOf = (lang: Lang, row: { name_ar: string; name_fr: string } | null | undefined) =>
  row ? (lang === "ar" ? row.name_ar || row.name_fr : row.name_fr || row.name_ar) : "";
