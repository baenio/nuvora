import { describe, expect, it } from "vitest";
import { EMBEDDING_DIM } from "@/lib/constants";
import { cosineSimilarity, lexicalScore, localEmbed, tokenize } from "@/lib/embeddings";

describe("localEmbed", () => {
  it("creates a deterministic normalized vector", () => {
    const first = localEmbed("Kaffee und Klimawandel");
    const second = localEmbed("Kaffee und Klimawandel");

    expect(first).toHaveLength(EMBEDDING_DIM);
    expect(first).toEqual(second);

    const norm = Math.sqrt(first.reduce((sum, value) => sum + value * value, 0));
    expect(norm).toBeCloseTo(1, 5);
  });

  it("scores related texts higher than unrelated texts", () => {
    const query = localEmbed("Wie beeinflusst der Klimawandel die Landwirtschaft?");
    const related = localEmbed(
      "Der Klimawandel verändert Niederschläge und erschwert die Landwirtschaft.",
    );
    const unrelated = localEmbed("Die Geschichte des Kaffees beginnt in Äthiopien.");

    expect(cosineSimilarity(query, related)).toBeGreaterThan(cosineSimilarity(query, unrelated));
  });
});

describe("lexicalScore", () => {
  it("finds shared terms", () => {
    expect(lexicalScore("Kaffee Handel", "Der Kaffeehandel prägte den Handel.")).toBeGreaterThan(
      0.3,
    );
    expect(lexicalScore("Kaffee Handel", "Ein Text über Sterne.")).toBe(0);
  });
});

describe("tokenize", () => {
  it("drops stop words and short tokens", () => {
    const tokens = tokenize("Die Geschichte des Kaffees und des Handels");
    expect(tokens).toContain("geschichte");
    expect(tokens).toContain("kaffees");
    expect(tokens).not.toContain("und");
    expect(tokens).not.toContain("die");
  });
});
