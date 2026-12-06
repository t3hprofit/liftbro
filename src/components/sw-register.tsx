"use client";

import { useEffect } from "react";

export function SwRegister() {
  useEffect(() => {
    // Ask the browser not to clear our data when space runs low or the site
    // goes unused for a while (Safari's 7-day rule). Granted silently or not
    // at all; installed PWAs usually get it.
    navigator.storage?.persist?.().catch(() => {});
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline support is progressive enhancement; app works without it.
    });
  }, []);

  return null;
}
