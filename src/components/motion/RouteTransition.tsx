"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { ViewTransition, type ReactNode } from "react";

/*
 * Page-to-page motion, through React's <ViewTransition> and the browser's
 * View Transitions API (globals.css holds the keyframes). A boundary keyed by
 * the route exits and enters on navigation; the class it gets depends on the
 * navigation's transition type:
 *   nav-forward   deeper into the app   (slides toward reading direction)
 *   nav-back      back up a level       (slides the other way)
 *   ticket-issue  a ticket just issued  (rises into place)
 *   untyped       anything else         (soft fade and lift)
 * Browser Back/Forward skip view transitions by design, so history and scroll
 * restoration stay native. Without API support pages simply swap.
 */
const TYPES = {
  "nav-forward": "nav-forward",
  "nav-back": "nav-back",
  "ticket-issue": "ticket-issue",
  default: "page",
};

export function RouteTransition({ id, children }: { id: string; children: ReactNode }) {
  return (
    <ViewTransition key={id} enter={TYPES} exit={TYPES} default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}

/**
 * Top level: animates only when the section changes (home, sign-in, app,
 * counter, dashboard). Inside a section the shell stays mounted, so its
 * realtime subscriptions survive, and the shell animates its own content.
 */
export function SectionTransition({ children }: { children: ReactNode }) {
  const segment = useSelectedLayoutSegment();
  return <RouteTransition id={segment ?? "home"}>{children}</RouteTransition>;
}
