import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { slugify } from "./utils";

type Slide = {
  title: string;
  bullets: string[];
};

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;

function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (context.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
      }
      current = word;
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines;
}

function drawSlide(
  context: CanvasRenderingContext2D,
  slide: Slide,
  index: number,
  total: number,
  progress: number,
) {
  const gradient = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
  gradient.addColorStop(0, "#060913");
  gradient.addColorStop(0.55, "#101736");
  gradient.addColorStop(1, "#241048");
  context.fillStyle = gradient;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  const glow = context.createRadialGradient(160, 120, 10, 160, 120, 720);
  glow.addColorStop(0, "rgba(92,225,255,0.42)");
  glow.addColorStop(1, "rgba(92,225,255,0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  const purpleGlow = context.createRadialGradient(
    WIDTH - 100,
    HEIGHT - 300,
    20,
    WIDTH - 100,
    HEIGHT - 300,
    800,
  );
  purpleGlow.addColorStop(0, "rgba(168,85,247,0.4)");
  purpleGlow.addColorStop(1, "rgba(168,85,247,0)");
  context.fillStyle = purpleGlow;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  context.fillStyle = "rgba(255,255,255,0.55)";
  context.font = "600 30px Roboto, Arial, sans-serif";
  context.textAlign = "left";
  context.fillText(`NUVORA · ${index + 1}/${total}`, 84, 130);

  context.fillStyle = "#5ce1ff";
  context.fillRect(84, 164, 160, 6);

  context.fillStyle = "#ffffff";
  context.font = "700 76px Roboto, Arial, sans-serif";
  const titleLines = wrapText(context, slide.title, WIDTH - 168);
  let y = 310;
  for (const line of titleLines.slice(0, 4)) {
    context.fillText(line, 84, y);
    y += 92;
  }

  y += 30;
  context.font = "400 42px Roboto, Arial, sans-serif";
  context.fillStyle = "rgba(255,255,255,0.88)";
  for (const bullet of slide.bullets) {
    const lines = wrapText(context, bullet, WIDTH - 220).slice(0, 3);
    context.fillStyle = "#5ce1ff";
    context.beginPath();
    context.arc(104, y - 14, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "rgba(255,255,255,0.88)";
    for (const line of lines) {
      context.fillText(line, 132, y);
      y += 58;
    }
    y += 24;
  }

  context.fillStyle = "rgba(255,255,255,0.14)";
  context.fillRect(84, HEIGHT - 160, WIDTH - 168, 8);
  context.fillStyle = "#5ce1ff";
  context.fillRect(84, HEIGHT - 160, (WIDTH - 168) * progress, 8);

  context.fillStyle = "rgba(255,255,255,0.5)";
  context.font = "500 26px Roboto, Arial, sans-serif";
  context.textAlign = "right";
  context.fillText("Nuvora", WIDTH - 84, HEIGHT - 104);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function renderVideoToMp4(options: {
  slides: Slide[];
  audioUrl: string;
  title: string;
  onProgress?: (progress: number) => void;
}): Promise<Blob> {
  if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined") {
    throw new Error("Dein Browser unterstützt den Videoexport nicht.");
  }

  const videoConfig = {
    codec: "avc1.640032",
    width: WIDTH,
    height: HEIGHT,
    framerate: FPS,
    bitrate: 4_500_000,
  };
  const videoSupport = await VideoEncoder.isConfigSupported(videoConfig);
  if (!videoSupport.supported) {
    throw new Error("Dein Browser kann dieses Videoformat nicht erzeugen.");
  }

  let audioBuffer: AudioBuffer | null = null;
  try {
    const response = await fetch(options.audioUrl);
    if (response.ok) {
      const data = await response.arrayBuffer();
      const audioContext = new AudioContext();
      audioBuffer = await audioContext.decodeAudioData(data);
      await audioContext.close();
    }
  } catch {
    audioBuffer = null;
  }

  const duration = Math.max(audioBuffer?.duration ?? 0, options.slides.length * 3.2, 8);
  const sampleRate = audioBuffer?.sampleRate ?? 48_000;
  const audioChannels = Math.min(audioBuffer?.numberOfChannels ?? 2, 2);

  const audioConfig = {
    codec: "mp4a.40.2",
    sampleRate,
    numberOfChannels: audioChannels,
    bitrate: 128_000,
  };
  const audioSupport = audioBuffer
    ? await AudioEncoder.isConfigSupported(audioConfig)
    : { supported: false };

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "avc", width: WIDTH, height: HEIGHT },
    ...(audioSupport.supported
      ? {
          audio: {
            codec: "aac" as const,
            sampleRate,
            numberOfChannels: audioChannels,
          },
        }
      : {}),
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });

  let encoderError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, metadata) => muxer.addVideoChunk(chunk, metadata),
    error: (error) => {
      encoderError = error;
    },
  });
  videoEncoder.configure(videoConfig);

  if (audioBuffer && audioSupport.supported) {
    const audioEncoder = new AudioEncoder({
      output: (chunk, metadata) => muxer.addAudioChunk(chunk, metadata),
      error: (error) => {
        encoderError = error;
      },
    });
    audioEncoder.configure(audioConfig);

    const chunkFrames = 1024;
    const totalFrames = audioBuffer.length;

    for (let offset = 0; offset < totalFrames; offset += chunkFrames) {
      const frames = Math.min(chunkFrames, totalFrames - offset);
      const data = new Float32Array(frames * audioChannels);
      for (let channel = 0; channel < audioChannels; channel += 1) {
        const source = audioBuffer.getChannelData(channel);
        data.set(source.subarray(offset, offset + frames), channel * frames);
      }
      const audioData = new AudioData({
        format: "f32-planar",
        sampleRate,
        numberOfFrames: frames,
        numberOfChannels: audioChannels,
        timestamp: Math.round((offset / sampleRate) * 1_000_000),
        data,
      });
      audioEncoder.encode(audioData);
      audioData.close();
    }
    await audioEncoder.flush();
    audioEncoder.close();
  }

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas ist in diesem Browser nicht verfügbar.");
  }

  const totalFrames = Math.ceil(duration * FPS);

  for (let frameIndex = 0; frameIndex < totalFrames; frameIndex += 1) {
    if (encoderError) {
      throw encoderError;
    }

    const time = frameIndex / FPS;
    const progress = time / duration;
    const slideIndex = Math.min(
      options.slides.length - 1,
      Math.floor(progress * options.slides.length),
    );
    const slide = options.slides[slideIndex];
    if (!slide) {
      continue;
    }

    drawSlide(context, slide, slideIndex, options.slides.length, progress);
    const frame = new VideoFrame(canvas, {
      timestamp: Math.round(time * 1_000_000),
      duration: Math.round((1 / FPS) * 1_000_000),
    });
    videoEncoder.encode(frame, { keyFrame: frameIndex % (FPS * 2) === 0 });
    frame.close();

    if (frameIndex % 30 === 0) {
      options.onProgress?.(progress);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  await videoEncoder.flush();
  videoEncoder.close();
  muxer.finalize();

  const buffer = muxer.target.buffer;
  if (!buffer) {
    throw new Error("Das Video konnte nicht zusammengesetzt werden.");
  }

  return new Blob([buffer], { type: "video/mp4" });
}

export async function exportVideoToMp4(options: {
  slides: Slide[];
  audioUrl: string;
  title: string;
  onProgress?: (progress: number) => void;
}): Promise<void> {
  const blob = await renderVideoToMp4(options);
  downloadBlob(blob, `${slugify(options.title) || "nuvora-video"}.mp4`);
}
