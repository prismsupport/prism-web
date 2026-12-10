"use client";

import { useCallback, useEffect, useState } from "react";
import { BILLING_CHANGED_EVENT } from "@/components/billing/BillingIntegrationForm";

// Billing health for the Owner: a dot on Billing Integration when the connection
// is not set up, failed its last test, or has not been verified.
// Returns null when everything is fine (or the user is not the Owner).
export default function useBillingHealth(enabled, pathname) {
  const [health, setHealth] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/supervisor/billing/config", { cache: "no-store" });
      if (!res.ok) return;
      const body = await res.json();

      if (!body.setupComplete) {
        setHealth({ level: "error", text: "Billing is not connected" });
      } else if (body.lastTestStatus === "failed") {
        setHealth({ level: "error", text: "The last billing connection test failed" });
      } else if (body.lastTestStatus !== "connected") {
        setHealth({ level: "warn", text: "Billing connection has not been verified" });
      } else {
        setHealth(null);
      }
    } catch {
      // A failed check never affects navigation.
    }
  }, []);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, pathname, load]);

  useEffect(() => {
    if (!enabled) return;
    window.addEventListener(BILLING_CHANGED_EVENT, load);
    return () => window.removeEventListener(BILLING_CHANGED_EVENT, load);
  }, [enabled, load]);

  return enabled ? health : null;
}