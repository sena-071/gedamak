import Image from "next/image";

/**
 * Official NAWBET logo (public/brand), cut from the supplied artwork.
 * - nawbet-mark.png: ticket + clock + arrow
 * - nawbet-wordmark.png / -light.png: "NAWBET" for light / dark grounds
 * - nawbet-logo.png: full lockup with the tagline
 */
type Tone = "light" | "dark";

/** The ticket-and-clock mark. On dark grounds it sits on a light tile so the navy parts stay visible. */
export function LogoMark({ size = 32, tone = "light" }: { size?: number; tone?: Tone }) {
  const img = (
    <Image src="/brand/nawbet-mark.png" alt="" width={360} height={279} aria-hidden="true" style={{ width: size, height: "auto" }} />
  );
  if (tone === "light") return img;
  return (
    <span className="inline-grid place-items-center rounded-md bg-canvas" style={{ padding: Math.round(size * 0.14) }} aria-hidden="true">
      {img}
    </span>
  );
}

export function Wordmark({ tone = "light", height = 18 }: { tone?: Tone; height?: number }) {
  return (
    <Image
      src={tone === "dark" ? "/brand/nawbet-wordmark-light.png" : "/brand/nawbet-wordmark.png"}
      alt="NAWBET"
      width={720}
      height={120}
      style={{ height, width: "auto" }}
    />
  );
}

/** Header lockup: mark + wordmark. */
export function Logo({ tone = "light", className = "" }: { tone?: Tone; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`} dir="ltr">
      <LogoMark size={tone === "dark" ? 30 : 40} tone={tone} />
      <Wordmark tone={tone} height={19} />
    </span>
  );
}

/** Full lockup with the tagline, for large brand moments. */
export function LogoFull({ width = 260 }: { width?: number }) {
  return (
    <Image src="/brand/nawbet-logo.png" alt="NAWBET — La file d’attente intelligente" width={720} height={580} style={{ width, height: "auto" }} />
  );
}
