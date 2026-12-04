"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { defaultModelSettings, type ModelSettings, type ModelTask } from "@/lib/models";

type ModelSettingsContextValue = {
  settings: ModelSettings;
  setModel: (task: ModelTask, modelId: string) => void;
  reset: () => void;
};

const ModelSettingsContext = createContext<ModelSettingsContextValue | null>(null);

export function ModelSettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<ModelSettings>(defaultModelSettings);

  const setModel = useCallback((task: ModelTask, modelId: string) => {
    setSettings((previous) => ({ ...previous, [task]: modelId }));
  }, []);

  const reset = useCallback(() => {
    setSettings(defaultModelSettings());
  }, []);

  return (
    <ModelSettingsContext.Provider value={{ settings, setModel, reset }}>
      {children}
    </ModelSettingsContext.Provider>
  );
}

export function useModelSettings(): ModelSettingsContextValue {
  const context = useContext(ModelSettingsContext);
  if (!context) {
    throw new Error("useModelSettings must be used inside ModelSettingsProvider");
  }
  return context;
}
