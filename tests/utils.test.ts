import { describe, expect, it } from "vitest";
import { slugify, truncate } from "@/lib/utils";

describe("utils", () => {
  it("truncates with an ellipsis", () => {
    expect(truncate("Kurzer Text", 20)).toBe("Kurzer Text");
    expect(truncate("Ein sehr langer Text", 10)).toBe("Ein sehr…");
  });

  it("slugifies German characters", () => {
    expect(slugify("Über Kaffee & Klima – Teil 2")).toBe("uber-kaffee-klima-teil-2");
  });
});
