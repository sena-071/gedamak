"use client";

import {
  AnimatePresence,
  motion,
  useAnimationFrame,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import { BellRing, Clock3 } from "lucide-react";
import { useRef } from "react";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";
import { WalletTicket } from "@/components/ticket/DigitalTicket";
import { Phone3D } from "@/components/three/Phone3D";
import { DEMO_NUMBER, ScreenLive } from "./screens";

const pad = (n: number) => `A-${String(n).padStart(3, "0")}`;

export interface DemoState {
  counters: number[];
  calling: number;
  ahead: number;
  turn: boolean;
  myCounter: number | null;
}

/**
 * The hero's product scene, in CSS 3D: a phone running the GEDAMAK app, the
 * ticket rising out of its screen toward the viewer, and interface chips
 * floating at their own depths. The rig leans toward the pointer and sways a
 * little when idle (stopped by the pause button and by reduced motion).
 */
export function HeroScene({ q, paused, px, py }: { q: DemoState; paused: boolean; px: MotionValue<number>; py: MotionValue<number> }) {
  const { d, dir } = useI18n();
  const reduce = useReducedMotion();
  const sway = useMotionValue(0);
  const t0 = useRef<number | null>(null);
  const side = dir === "rtl" ? -1 : 1;

  useAnimationFrame((t) => {
    if (paused || reduce) return;
    if (t0.current == null) t0.current = t;
    sway.set(Math.sin((t - t0.current) / 2600) * 4);
  });

  const ryRaw = useTransform(() => -16 * side + px.get() * 18 + sway.get());
  const rxRaw = useTransform(() => 7 - py.get() * 12 + sway.get() * 0.3);
  const ry = useSpring(ryRaw, { stiffness: 70, damping: 18 });
  const rx = useSpring(rxRaw, { stiffness: 70, damping: 18 });
  const shine = useTransform(ry, [-34, 0, 34], [20, 45, 70]);
  const glare = useMotionTemplate`linear-gradient(115deg, transparent ${useTransform(shine, (v) => v - 18)}%, rgb(255 255 255 / 0.16) ${shine}%, transparent ${useTransform(shine, (v) => v + 18)}%)`;
  const shadowX = useTransform(ry, [-34, 34], [40, -40]);

  const current = pad(q.counters[q.calling]);
  const eta = q.ahead * 3;

  return (
    <motion.div
      className="relative mx-auto h-[30rem] w-full max-w-[36rem] sm:h-[37rem]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.8, delay: 0.15 }}
    >
      {/* floor shadow */}
      <motion.div
        aria-hidden="true"
        className="absolute bottom-2 start-1/2 h-10 w-64 -translate-x-1/2 rounded-[50%] bg-black/55 blur-2xl rtl:translate-x-1/2"
        style={{ x: shadowX }}
      />
      <div className="absolute inset-0 grid place-items-center [perspective:1700px] max-sm:scale-[0.8]">
        <motion.div
          className="relative [transform-style:preserve-3d]"
          initial={{ rotateX: 38, rotateY: -48 * side, y: 160, z: -260 }}
          animate={{ rotateX: 0, rotateY: 0, y: 0, z: 0 }}
          transition={{ duration: 1.6, ease: ease.out, delay: 0.2 }}
        >
          <motion.div className="relative [transform-style:preserve-3d]" style={{ rotateX: rx, rotateY: ry }}>
            <Phone3D width={250} height={520} glare={glare}>
              <ScreenLive ahead={q.ahead} called={q.turn} current={current} />
            </Phone3D>

            {/* the ticket rises out of the screen toward the viewer */}
            <motion.div
              className="absolute start-[6px] top-[150px] w-[240px] [transform-style:preserve-3d]"
              initial={{ z: -40, x: 0, y: 20, rotateZ: 0 }}
              animate={{ z: 150, x: -165 * side, y: 70, rotateZ: -7 * side }}
              transition={{ duration: 1.5, ease: ease.out, delay: 1.05 }}
            >
              <WalletTicket
                size="md"
                compact
                number={DEMO_NUMBER}
                institution={d.landing.demoInstitution}
                service={d.landing.demoService}
                status={q.turn ? "called" : "waiting"}
                ahead={q.ahead}
                eta={eta}
                current={current}
                issuedAt="09:41"
                turnLine={q.myCounter ? d.landing.goTo(q.myCounter) : undefined}
                ground="var(--color-night)"
              />
            </motion.div>

            {/* counter chip, mid depth */}
            <Chip z={90} className="-start-28 top-16 max-sm:-start-10" delay={1.5}>
              <span className="size-2 rounded-full bg-mint animate-pulse-dot" />
              <span className="text-white/65">{d.landing.counter(q.calling + 1)}</span>
              <span className="numeral text-sm font-semibold text-white" dir="ltr">
                {current}
              </span>
            </Chip>

            {/* estimate chip, near */}
            <Chip z={190} className="-end-24 top-8 max-sm:-end-8" delay={1.7}>
              <Clock3 className="size-3.5 text-mint" aria-hidden="true" />
              <span className="tnum font-semibold text-white">{q.turn ? d.status.called : d.common.approx(eta)}</span>
            </Chip>

            {/* notification, nearest; appears when the turn approaches */}
            <AnimatePresence>
              {(q.ahead <= 1 || q.turn) && (
                <motion.div
                  key="notif"
                  className="absolute -end-32 top-[17rem] w-56 [transform-style:preserve-3d] max-sm:-end-6"
                  initial={{ z: 120, y: 20, scale: 0.9 }}
                  animate={{ z: 240, y: 0, scale: 1 }}
                  exit={{ z: 120, y: 20, scale: 0.9 }}
                  transition={{ type: "spring", stiffness: 260, damping: 24 }}
                >
                  <motion.div
                    className="flex items-start gap-2.5 rounded-[16px] bg-white p-3 text-night shadow-float"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-teal text-night">
                      <BellRing className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 text-xs leading-snug">
                      <b className="block font-semibold">GEDAMAK</b>
                      {q.turn ? d.notif.ticket_called(DEMO_NUMBER) : d.notif.turn_approaching(DEMO_NUMBER)}
                    </span>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      </div>
    </motion.div>
  );
}

function Chip({ z, className, delay, children }: { z: number; className: string; delay: number; children: React.ReactNode }) {
  return (
    <motion.div
      className={`absolute [transform-style:preserve-3d] ${className}`}
      initial={{ z: z - 140, scale: 0.85 }}
      animate={{ z, scale: 1 }}
      transition={{ duration: 1, ease: ease.out, delay }}
    >
      <motion.div
        className="flex items-center gap-2 whitespace-nowrap rounded-full bg-night-3 px-3.5 py-2 text-xs shadow-float ring-1 ring-inset ring-white/12"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
