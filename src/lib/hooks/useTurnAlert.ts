"use client";

import { useCallback, useSyncExternalStore } from "react";

/*
 * Browser notification permission. The "your turn" alert itself lives in
 * AppDataProvider so it fires on every screen of the signed-in area.
 */
const permListeners = new Set<() => void>();
const readPerm = (): NotificationPermission | "unsupported" =>
  typeof Notification === "undefined" ? "unsupported" : Notification.permission;

export function useNotificationPermission() {
  const perm = useSyncExternalStore(
    (cb) => {
      permListeners.add(cb);
      return () => permListeners.delete(cb);
    },
    readPerm,
    () => "default" as const,
  );
  const request = useCallback(async () => {
    if (typeof Notification === "undefined") return;
    await Notification.requestPermission();
    permListeners.forEach((l) => l());
  }, []);
  return { perm, request };
}
