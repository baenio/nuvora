"use client";

import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { ModelSettingsProvider } from "@/components/model-settings-provider";
import { TooltipProvider } from "@/components/ui/tooltip";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <ModelSettingsProvider>
        <TooltipProvider delayDuration={250}>{children}</TooltipProvider>
      </ModelSettingsProvider>
      <Toaster
        position="bottom-right"
        toastOptions={{
          classNames: {
            toast: "border-border bg-card text-card-foreground shadow-lg rounded-xl text-sm",
            description: "text-muted-foreground",
          },
        }}
      />
    </ThemeProvider>
  );
}
