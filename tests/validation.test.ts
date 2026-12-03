import { describe, expect, it } from "vitest";
import { storedAudioScriptSchema } from "@/lib/audio-schema";
import { mindMapDataSchema } from "@/lib/mindmap-schema";
import {
  chatRequestSchema,
  noteCreateSchema,
  studioKindSchema,
  urlSourceSchema,
} from "@/lib/validation";

describe("validation schemas", () => {
  it("applies chat defaults", () => {
    const parsed = chatRequestSchema.parse({
      notebookId: "notebook-1",
      message: "Was sagen die Quellen?",
    });
    expect(parsed.sourceIds).toEqual([]);
  });

  it("rejects non-http urls", () => {
    expect(
      urlSourceSchema.safeParse({ notebookId: "n1", url: "javascript:alert(1)" }).success,
    ).toBe(false);
  });

  it("accepts valid notes and rejects empty titles", () => {
    expect(
      noteCreateSchema.safeParse({
        notebookId: "n1",
        title: "Notiz",
        content: "Inhalt",
      }).success,
    ).toBe(true);
    expect(
      noteCreateSchema.safeParse({ notebookId: "n1", title: "   ", content: "" }).success,
    ).toBe(false);
  });

  it("limits studio kinds", () => {
    expect(studioKindSchema.safeParse("FAQ").success).toBe(true);
    expect(studioKindSchema.safeParse("PODCAST").success).toBe(false);
  });

  it("validates stored audio scripts with optional full audio", () => {
    const script = {
      title: "Test",
      lines: [
        { speaker: "host", text: "Hallo" },
        { speaker: "expert", text: "Guten Tag" },
      ],
      audioUrl: "https://example.com/audio.mp3",
    };
    expect(storedAudioScriptSchema.safeParse(script).success).toBe(true);
  });

  it("validates mind map data", () => {
    const data = {
      title: "Thema",
      nodes: [{ id: "root", label: "Thema", parentId: null }],
      edges: [],
    };
    expect(mindMapDataSchema.safeParse(data).success).toBe(true);
    expect(mindMapDataSchema.safeParse({ ...data, nodes: [] }).success).toBe(true);
  });
});
