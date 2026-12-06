export const MODEL_TASKS = [
  "chat",
  "studio",
  "speech",
  "youtube",
  "transcription",
  "video",
] as const;

export type ModelTask = (typeof MODEL_TASKS)[number];

export type ModelOption = {
  id: string;
  label: string;
  note: string;
  price: string;
  info: string;
  free?: boolean;
};

const FREE_CHAT_MODELS: ModelOption[] = [
  {
    id: "nvidia/nemotron-3.5-lightning-free",
    label: "Nemotron 3.5 Lightning",
    note: "Gratis · Standard",
    price: "Gratis",
    info: "1M Kontext · Reasoning · Tools",
    free: true,
  },
  {
    id: "reflection/beam-contributor",
    label: "Beam 1.0 Contributor",
    note: "Gratis",
    price: "Gratis",
    info: "1M Kontext · Reasoning",
    free: true,
  },
  {
    id: "recursive/flint-v1.1",
    label: "Flint 1.1",
    note: "Gratis",
    price: "Gratis",
    info: "262K Kontext · Open Weights",
    free: true,
  },
  {
    id: "stealth/glyph-cluster",
    label: "Glyph Cluster",
    note: "Gratis",
    price: "Gratis",
    info: "256K Kontext · Reasoning",
    free: true,
  },
];

const PAID_CHAT_MODELS: ModelOption[] = [
  {
    id: "google/gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    note: "Empfohlen",
    price: "$0.30 / $2.50 · 1M",
    info: "1M Kontext · Vision · schnell",
  },
  {
    id: "google/gemini-2.5-flash-lite",
    label: "Gemini 2.5 Flash Lite",
    note: "Günstig",
    price: "$0.10 / $0.40 · 1M",
    info: "1M Kontext · Vision · sehr günstig",
  },
  {
    id: "google/gemini-3.8-flash",
    label: "Gemini 3.8 Flash",
    note: "Stark",
    price: "$0.75 / $3.75 · 1M",
    info: "1M Kontext · Vision · aktuell",
  },
  {
    id: "openai/gpt-5-mini",
    label: "GPT-5 mini",
    note: "Günstig",
    price: "$0.25 / $2.00 · 1M",
    info: "400K Kontext · Reasoning · Vision",
  },
  {
    id: "anthropic/claude-haiku-4.5",
    label: "Claude Haiku 4.5",
    note: "Schnell",
    price: "$1 / $5 · 1M",
    info: "200K Kontext · Vision · präzise",
  },
];

export const MODEL_OPTIONS: Record<ModelTask, ModelOption[]> = {
  chat: [...FREE_CHAT_MODELS, ...PAID_CHAT_MODELS],
  studio: [
    {
      ...PAID_CHAT_MODELS[0],
      note: "Empfohlen · Standard",
    },
    ...FREE_CHAT_MODELS,
    ...PAID_CHAT_MODELS.slice(1),
  ],
  speech: [
    {
      id: "fish-audio/s3-pro-free",
      label: "Fish Audio S3 Pro",
      note: "Gratis · Standard",
      price: "Gratis",
      info: "Schnell · Deutsch",
      free: true,
    },
    {
      id: "openai/tts-1",
      label: "OpenAI TTS",
      note: "6 Stimmen",
      price: "$15 / 1M Zeichen",
      info: "MP3 & WAV · 24 kHz",
    },
    {
      id: "google/gemini-3.8-flash-tts",
      label: "Gemini 3.8 Flash TTS",
      note: "Natürlich",
      price: "$9 / 1M Audio-Token",
      info: "Natürliche Stimmen · tokenbasiert",
    },
  ],
  youtube: [
    {
      id: "google/gemini-2.5-flash",
      label: "Gemini 2.5 Flash",
      note: "Empfohlen · Standard",
      price: "$0.30 / $2.50 · 1M",
      info: "1M Kontext · Video & Audio",
    },
    {
      id: "google/gemini-3.8-flash",
      label: "Gemini 3.8 Flash",
      note: "Stark",
      price: "$0.75 / $3.75 · 1M",
      info: "1M Kontext · Video & Audio",
    },
    {
      id: "google/gemini-3.5-flash",
      label: "Gemini 3.5 Flash",
      note: "Günstig",
      price: "$1.50 / $9 · 1M",
      info: "1M Kontext · Video & Audio",
    },
  ],
  transcription: [
    {
      id: "openai/whisper-1",
      label: "Whisper",
      note: "Günstig · Standard",
      price: "$0.006 / Min",
      info: "Mehrsprachig · robust",
    },
    {
      id: "microsoft/mai-transcribe-2",
      label: "MAI Transcribe 2",
      note: "Günstigste",
      price: "$0.0017 / Min",
      info: "Schnell · mehrsprachig",
    },
    {
      id: "assemblyai/stt-3.7",
      label: "AssemblyAI STT-3.7",
      note: "Schnell",
      price: "$0.0035 / Min",
      info: "Präzise · viele Sprachen",
    },
    {
      id: "google/gemini-3.5-transcribe",
      label: "Gemini 3.5 Transcribe",
      note: "Kontext",
      price: "Tokenbasiert",
      info: "Audio-Verständnis · Kontext",
    },
  ],
  video: [
    {
      id: "spacexai/grok-imagine-video-1.5-lite",
      label: "Grok Video Lite",
      note: "Günstig · Standard",
      price: "$0.02–0.14 / Sek",
      info: "480p–1080p · 9:16",
    },
    {
      id: "google/veo-3.1-lite-generate-001",
      label: "Veo 3.1 Lite",
      note: "Günstig",
      price: "$0.03–0.08 / Sek",
      info: "720p/1080p · mit Audio",
    },
    {
      id: "bytedance/seedance-2.0-mini",
      label: "Seedance 2.0 Mini",
      note: "Schnell",
      price: "Tokenbasiert",
      info: "480p/720p · schnell",
    },
    {
      id: "alibaba/wan-v2.6-t2v",
      label: "Wan 2.6",
      note: "Günstig",
      price: "$0.10–0.15 / Sek",
      info: "720p/1080p",
    },
    {
      id: "klingai/kling-v2.5-turbo-t2v",
      label: "Kling 2.5 Turbo",
      note: "Günstig",
      price: "$0.042–0.07 / Sek",
      info: "Standard/Pro",
    },
  ],
};

export const DEFAULT_MODEL_SETTINGS: ModelSettings = {
  chat: "nvidia/nemotron-3.5-lightning-free",
  studio: "google/gemini-2.5-flash",
  speech: "fish-audio/s3-pro-free",
  youtube: "google/gemini-2.5-flash",
  transcription: "openai/whisper-1",
  video: "spacexai/grok-imagine-video-1.5-lite",
};

export type ModelSettings = Record<ModelTask, string>;

export const SPEECH_VOICES = [
  { id: "nova", label: "Nova · weiblich" },
  { id: "onyx", label: "Onyx · männlich" },
  { id: "alloy", label: "Alloy · neutral" },
  { id: "echo", label: "Echo · männlich" },
  { id: "fable", label: "Fable · britisch" },
  { id: "shimmer", label: "Shimmer · weiblich" },
] as const;

export type SpeechVoice = (typeof SPEECH_VOICES)[number]["id"];

export const DEFAULT_SPEECH_VOICES = {
  host: "nova" as SpeechVoice,
  expert: "onyx" as SpeechVoice,
};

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
