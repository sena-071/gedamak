import type { CSSProperties } from "react";

/**
 * A translucent glass cube in real CSS 3D (six faces), lit turquoise and
 * electric blue like the cubes in the supplied renders. It turns slowly on its
 * own (CSS keyframes, stopped by reduced motion); the parent moves it in depth.
 */
export function GlassCube({
  size = 40,
  hue = "teal",
  spin = 14,
  delay = 0,
  className = "",
  style,
}: {
  size?: number;
  hue?: "teal" | "blue";
  /** Seconds per turn. */
  spin?: number;
  delay?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const h = size / 2;
  const tint = hue === "teal" ? "0 223 219" : "22 139 255";
  const face: CSSProperties = {
    position: "absolute",
    inset: 0,
    borderRadius: Math.max(3, size * 0.12),
    background: `linear-gradient(145deg, rgb(${tint} / 0.55), rgb(${tint} / 0.14) 55%, rgb(241 247 255 / 0.18))`,
    boxShadow: `inset 0 0 0 1px rgb(241 247 255 / 0.35), inset 0 0 ${size * 0.4}px rgb(${tint} / 0.45), 0 0 ${size * 0.6}px rgb(${tint} / 0.25)`,
    backfaceVisibility: "visible",
  };
  const faces = [
    `translateZ(${h}px)`,
    `rotateY(180deg) translateZ(${h}px)`,
    `rotateY(90deg) translateZ(${h}px)`,
    `rotateY(-90deg) translateZ(${h}px)`,
    `rotateX(90deg) translateZ(${h}px)`,
    `rotateX(-90deg) translateZ(${h}px)`,
  ];
  return (
    <div aria-hidden="true" className={`[transform-style:preserve-3d] ${className}`} style={{ width: size, height: size, ...style }}>
      <div
        className="cube-spin relative h-full w-full [transform-style:preserve-3d]"
        style={{ animationDuration: `${spin}s`, animationDelay: `${-delay}s` }}
      >
        {faces.map((t, i) => (
          <span key={i} style={{ ...face, transform: t, opacity: i === 0 ? 1 : 0.85 }} />
        ))}
      </div>
    </div>
  );
}
