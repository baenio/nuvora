"use client";

import { Coins } from "lucide-react";
import { useEffect, useState } from "react";

type Credits = {
  balance: number;
  totalUsed: number;
};

export function GatewayCreditsChip() {
  const [credits, setCredits] = useState<Credits | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/gateway/credits", { cache: "no-store" });
        if (!response.ok) {
          return;
        }
        const data: unknown = await response.json();
        if (
          !cancelled &&
          data &&
          typeof data === "object" &&
          "balance" in data &&
          typeof data.balance === "number"
        ) {
          setCredits({
            balance: data.balance,
            totalUsed:
              "totalUsed" in data && typeof data.totalUsed === "number" ? data.totalUsed : 0,
          });
        }
      } catch {
        // The chip is optional; keep it hidden when the endpoint is unavailable.
      }
    }

    void load();
    const interval = window.setInterval(() => void load(), 5 * 60 * 1000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  if (!credits) {
    return null;
  }

  const formatted = new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "USD",
  }).format(credits.balance);

  return (
    <div
      className="fixed bottom-4 right-4 z-40 flex items-center gap-1.5 rounded-full border border-border/80 bg-card/95 px-3 py-1.5 text-[10px] font-medium text-muted-foreground shadow-lg backdrop-blur"
      title="Verbleibendes Guthaben im Vercel AI Gateway"
    >
      <Coins className="size-3.5 text-primary" />
      <span>AI-Guthaben</span>
      <span className="font-semibold text-foreground">{formatted}</span>
    </div>
  );
}
