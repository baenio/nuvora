export type CitationMarker = {
  marker: number;
  index: number;
  length: number;
};

export function extractCitationMarkers(text: string): CitationMarker[] {
  const results: CitationMarker[] = [];
  const pattern = /\[(\d{1,3})\]/g;
  let match = pattern.exec(text);

  while (match) {
    const raw = match[1];
    if (raw) {
      const marker = Number.parseInt(raw, 10);
      if (Number.isFinite(marker) && marker > 0) {
        results.push({
          marker,
          index: match.index,
          length: match[0].length,
        });
      }
    }
    match = pattern.exec(text);
  }

  return results;
}

export function uniqueCitedMarkers(text: string): number[] {
  return [...new Set(extractCitationMarkers(text).map((entry) => entry.marker))].sort(
    (left, right) => left - right,
  );
}

export function hasValidCitations(text: string, maxMarker: number): boolean {
  return extractCitationMarkers(text).every(
    (entry) => entry.marker >= 1 && entry.marker <= maxMarker,
  );
}
