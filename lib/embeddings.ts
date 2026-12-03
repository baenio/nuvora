import { EMBEDDING_DIM, LOCAL_EMBEDDING_MODEL } from "./constants";

const STOP_WORDS = new Set([
  "aber",
  "alle",
  "allen",
  "aller",
  "alles",
  "als",
  "also",
  "am",
  "an",
  "andere",
  "auch",
  "auf",
  "aus",
  "bei",
  "bin",
  "bis",
  "bist",
  "da",
  "damit",
  "dann",
  "das",
  "dass",
  "dein",
  "dem",
  "den",
  "der",
  "des",
  "die",
  "dies",
  "diese",
  "dem",
  "ein",
  "eine",
  "einem",
  "einen",
  "einer",
  "eines",
  "er",
  "es",
  "für",
  "hat",
  "haben",
  "hier",
  "ich",
  "im",
  "in",
  "ist",
  "ja",
  "kann",
  "mit",
  "nach",
  "nicht",
  "noch",
  "nur",
  "oder",
  "sich",
  "sie",
  "sind",
  "so",
  "über",
  "um",
  "und",
  "uns",
  "von",
  "vor",
  "war",
  "was",
  "wenn",
  "wer",
  "wie",
  "wir",
  "wird",
  "wo",
  "zu",
  "zum",
  "zur",
]);

const WORD_PATTERN = /[\p{L}\p{N}]+/gu;

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(WORD_PATTERN) ?? []).filter(
    (token) => token.length > 1 && !STOP_WORDS.has(token),
  );
}

function hashToken(token: string): number {
  let hash = 2_166_136_261;
  for (let index = 0; index < token.length; index += 1) {
    hash ^= token.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

export function localEmbed(text: string, dimensions = EMBEDDING_DIM): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  const tokens = tokenize(text);

  if (tokens.length === 0) {
    return vector;
  }

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token) {
      continue;
    }
    vector[hashToken(token) % dimensions] += 1;

    const next = tokens[index + 1];
    if (next) {
      vector[hashToken(`${token}_${next}`) % dimensions] += 0.45;
    }
  }

  let norm = 0;
  for (const value of vector) {
    norm += value * value;
  }

  norm = Math.sqrt(norm);
  if (norm === 0) {
    return vector;
  }

  return vector.map((value) => value / norm);
}

export function cosineSimilarity(left: number[], right: number[]): number {
  const length = Math.min(left.length, right.length);
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;

  for (let index = 0; index < length; index += 1) {
    const a = left[index] ?? 0;
    const b = right[index] ?? 0;
    dot += a * b;
    leftNorm += a * a;
    rightNorm += b * b;
  }

  if (leftNorm === 0 || rightNorm === 0) {
    return 0;
  }

  return dot / Math.sqrt(leftNorm * rightNorm);
}

export function lexicalScore(query: string, content: string): number {
  const queryTokens = new Set(tokenize(query));
  if (queryTokens.size === 0) {
    return 0;
  }

  const contentTokens = tokenize(content);
  const contentSet = new Set(contentTokens);
  let matches = 0;
  for (const token of queryTokens) {
    if (contentSet.has(token)) {
      matches += 1;
    }
  }

  const overlap = matches / queryTokens.size;
  const phraseBonus = content.toLowerCase().includes(query.toLowerCase().trim()) ? 0.25 : 0;
  return Math.min(1, overlap + phraseBonus);
}

export { LOCAL_EMBEDDING_MODEL };
