import type { Lang } from "./I18nProvider";

/** Pick the Arabic or French name of a catalog row. */
export const nameOf = (lang: Lang, row: { name_ar: string; name_fr: string } | null | undefined) =>
  row ? (lang === "ar" ? row.name_ar || row.name_fr : row.name_fr || row.name_ar) : "";
