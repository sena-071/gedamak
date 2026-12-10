import Image from "next/image";

/**
 * GEDAMAK identity: the official ticket-and-clock mark (public/brand, cut from
 * the supplied artwork) with the name set in Alexandria, in the mark's navy
 * and teal. The app name is GEDAMAK everywhere.
 */
type Tone = "light" | "dark";

/** The ticket-and-clock mark. On dark grounds it sits on a light tile so the navy parts stay visible. */
export function LogoMark({ size = 32, tone = "light" }: { size?: number; tone?: Tone }) {
  const img = (
    <Image src="/brand/nawbet-mark.png" alt="" width={360} height={279} aria-hidden="true" style={{ width: size, height: "auto" }} />
  );
  if (tone === "light") return img;
  return (
    <span className="inline-grid place-items-center rounded-md bg-paper" style={{ padding: Math.round(size * 0.14) }} aria-hidden="true">
      {img}
    </span>
  );
}

/** "GEDAMAK" in type; `height` is the cap height in px. */
export function Wordmark({ tone = "light", height = 18 }: { tone?: Tone; height?: number }) {
  return (
    <span
      className="font-display inline-block font-bold leading-none tracking-[-0.02em]"
      style={{ fontSize: Math.round(height * 1.36) }}
      dir="ltr"
      lang="fr"
    >
      <span className={tone === "dark" ? "text-white" : "text-navy"}>GEDA</span>
      <span className={tone === "dark" ? "text-mint" : "text-teal-ink"}>MAK</span>
    </span>
  );
}

/** Header lockup: mark + name. */
export function Logo({ tone = "light", className = "" }: { tone?: Tone; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`} dir="ltr">
      <LogoMark size={tone === "dark" ? 30 : 40} tone={tone} />
      <Wordmark tone={tone} height={16} />
    </span>
  );
}
