import { describe, expect, it } from "vitest";
import { extractCitationMarkers, hasValidCitations, uniqueCitedMarkers } from "@/lib/citations";

describe("citation helpers", () => {
  it("extracts markers with positions", () => {
    const markers = extractCitationMarkers("Aussage [1] und [12][3].");
    expect(markers.map((entry) => entry.marker)).toEqual([1, 12, 3]);
    expect(markers[0]?.index).toBe(8);
    expect(markers[0]?.length).toBe(3);
  });

  it("deduplicates markers", () => {
    expect(uniqueCitedMarkers("[2] [1] [2] [3]")).toEqual([1, 2, 3]);
  });

  it("validates markers against available citations", () => {
    expect(hasValidCitations("Belegt [1] und [2].", 2)).toBe(true);
    expect(hasValidCitations("Belegt [3].", 2)).toBe(false);
  });

  it("ignores plain brackets that are not citations", () => {
    expect(uniqueCitedMarkers("Kein Zitat [abc] oder [0].")).toEqual([]);
  });
});
