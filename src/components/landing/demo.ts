"use client";

import { useCallback, useEffect, useState } from "react";

/* ───────────── Illustrative queue engine (no backend data) ───────────── */

const MINE = 42;
const START = { next: 39, counters: [36, 38, 37], last: 1 };

export function useDemoQueue(running: boolean) {
  const [s, setS] = useState(START);
  const [hold, setHold] = useState(0);

  const advance = useCallback(() => {
    setS((p) => {
      if (p.next > MINE) return START; // after the "your turn" moment, start again
      const k = (p.last + 1) % 3;
      const counters = p.counters.slice();
      counters[k] = p.next;
      return { next: p.next + 1, counters, last: k };
    });
  }, []);

  const turn = s.next > MINE;
  useEffect(() => {
    if (!running) return;
    const id = setTimeout(() => {
      if (turn && hold < 1) setHold((h) => h + 1); // linger on "your turn"
      else {
        setHold(0);
        advance();
      }
    }, 2600);
    return () => clearTimeout(id);
  }, [running, s, turn, hold, advance]);

  return {
    counters: s.counters,
    calling: s.last,
    ahead: Math.max(0, MINE - s.next),
    turn,
    myCounter: turn ? s.last + 1 : null,
    step: () => {
      setHold(0);
      advance();
    },
  };
}

export const pad = (n: number) => String(n).padStart(3, "0");
