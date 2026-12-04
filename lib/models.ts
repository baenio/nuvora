export const MODEL_TASKS = ["chat", "studio", "speech", "youtube", "transcription"] as const;

export type ModelTask = (typeof MODEL_TASKS)[number];

export type ModelOption = {
  id: string;
  label: string;
  note: string;
};

export const MODEL_OPTIONS: Record<ModelTask, ModelOption[]> = {
  chat: [
    {
      id: "nvidia/nemotron-3.5-lightning-free",
      label: "Nemotron 3.5 Lightning",
      note: "Gratis · Standard",
    },
    { id: "stealth/glyph-cluster", label: "Glyph Cluster", note: "Gratis" },
    { id: "recursive/flint-v1.1", label: "Flint 1.1", note: "Gratis" },
    {
      id: "google/gemini-2.5-flash-lite",
      label: "Gemini 2.5 Flash Lite",
      note: "Günstig",
    },
    { id: "mistral/mistral-nemo", label: "Mistral Nemo", note: "Günstig" },
  ],
  studio: [
    {
      id: "google/gemini-2.5-flash",
      label: "Gemini 2.5 Flash",
      note: "Günstig · Standard",
    },
    {
      id: "google/gemini-2.5-flash-lite",
      label: "Gemini 2.5 Flash Lite",
      note: "Günstig",
    },
    { id: "alibaba/qwen3.7-flash", label: "Qwen 3.7 Flash", note: "Günstig" },
    { id: "mistral/mistral-nemo", label: "Mistral Nemo", note: "Günstig" },
    {
      id: "nvidia/nemotron-3.5-lightning-free",
      label: "Nemotron 3.5 Lightning",
      note: "Gratis",
    },
  ],
  speech: [
    {
      id: "fish-audio/s3-pro-free",
      label: "Fish Audio S3 Pro",
      note: "Gratis · Standard",
    },
    { id: "openai/tts-1", label: "OpenAI TTS", note: "Günstig" },
    {
      id: "google/gemini-3.8-flash-tts",
      label: "Gemini Flash TTS",
      note: "Günstig",
    },
  ],
  youtube: [
    {
      id: "google/gemini-2.5-flash",
      label: "Gemini 2.5 Flash",
      note: "Günstig · Standard",
    },
    {
      id: "google/gemini-2.5-flash-lite",
      label: "Gemini 2.5 Flash Lite",
      note: "Günstig",
    },
    { id: "google/gemini-3.5-flash", label: "Gemini 3.5 Flash", note: "Günstig" },
  ],
  transcription: [
    {
      id: "openai/whisper-1",
      label: "Whisper",
      note: "Günstig · Standard",
    },
    {
      id: "microsoft/mai-transcribe-2",
      label: "MAI Transcribe 2",
      note: "Günstig",
    },
    {
      id: "google/gemini-3.5-transcribe",
      label: "Gemini Transcribe",
      note: "Günstig",
    },
  ],
};

export const DEFAULT_MODEL_SETTINGS: ModelSettings = {
  chat: "nvidia/nemotron-3.5-lightning-free",
  studio: "google/gemini-2.5-flash",
  speech: "fish-audio/s3-pro-free",
  youtube: "google/gemini-2.5-flash",
  transcription: "openai/whisper-1",
};

export type ModelSettings = Record<ModelTask, string>;

export function defaultModelSettings(): ModelSettings {
  return { ...DEFAULT_MODEL_SETTINGS };
}

export function isAllowedModel(task: ModelTask, modelId: string): boolean {
  return MODEL_OPTIONS[task].some((option) => option.id === modelId);
}

export function resolveModel(task: ModelTask, modelId: string | undefined): string {
  if (modelId && isAllowedModel(task, modelId)) {
    return modelId;
  }
  return DEFAULT_MODEL_SETTINGS[task];
}
