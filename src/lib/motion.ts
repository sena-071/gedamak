/**
 * Motion tokens. One easing family and three durations everywhere, so the
 * product moves with one voice. Exits are shorter than entrances.
 */
export const ease = {
  out: [0.22, 1, 0.36, 1] as const,
  inOut: [0.65, 0, 0.35, 1] as const,
  in: [0.4, 0, 1, 1] as const,
};

export const dur = { fast: 0.16, base: 0.28, slow: 0.56 };

export const spring = {
  /** Ticket digits, pills, active indicators. */
  snappy: { type: "spring" as const, stiffness: 520, damping: 40 },
  /** Cards and panels settling into place. */
  soft: { type: "spring" as const, stiffness: 260, damping: 30 },
};

/** Staggered entrance for a group (used once per screen, never on scroll). */
export const stagger = (step = 0.06, delay = 0) => ({
  hidden: {},
  show: { transition: { staggerChildren: step, delayChildren: delay } },
});

export const rise = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: dur.slow, ease: ease.out } },
};
