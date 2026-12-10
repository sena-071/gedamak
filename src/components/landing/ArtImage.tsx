import type { Ref } from "react";
import { preload } from "react-dom";

/*
 * The two supplied GEDAMAK renders, served as AVIF and WebP at three widths
 * (generated from the originals in public/images, which are kept as supplied).
 * Plain <picture> on purpose: the files are already optimised and static, so
 * they come straight from the CDN with no runtime image work.
 */
export type ArtName = "gedamak-hero-phone" | "gedamak-hero-qr";

const WIDTHS = [720, 1080, 1448] as const;
const set = (name: ArtName, ext: "avif" | "webp") => WIDTHS.map((w) => `/images/${name}-${w}.${ext} ${w}w`).join(", ");

export function ArtImage({
  name,
  alt,
  sizes,
  priority = false,
  className = "",
  imgRef,
}: {
  name: ArtName;
  alt: string;
  sizes: string;
  /** The hero: preloaded at high priority, never lazy. */
  priority?: boolean;
  className?: string;
  imgRef?: Ref<HTMLImageElement>;
}) {
  if (priority) {
    preload(`/images/${name}-1448.avif`, { as: "image", imageSrcSet: set(name, "avif"), imageSizes: sizes, type: "image/avif", fetchPriority: "high" });
  }
  return (
    <picture>
      <source type="image/avif" srcSet={set(name, "avif")} sizes={sizes} />
      <source type="image/webp" srcSet={set(name, "webp")} sizes={sizes} />
      <img
        ref={imgRef}
        src={`/images/${name}.jpg`}
        alt={alt}
        width={1448}
        height={1086}
        sizes={sizes}
        decoding="async"
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        className={className}
        draggable={false}
      />
    </picture>
  );
}
