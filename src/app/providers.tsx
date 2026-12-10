"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { I18nProvider } from "@/lib/i18n/I18nProvider";
import { ToastProvider } from "@/components/ui/Toast";
import { DemoBanner } from "@/components/layout/DemoBanner";
import { SectionTransition } from "@/components/motion/RouteTransition";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <I18nProvider>
        <AuthProvider>
          <ToastProvider>
            <DemoBanner />
            <SectionTransition>{children}</SectionTransition>
          </ToastProvider>
        </AuthProvider>
      </I18nProvider>
    </MotionConfig>
  );
}
