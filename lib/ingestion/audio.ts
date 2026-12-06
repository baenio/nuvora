function skipId3(bytes: Uint8Array): number {
  if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) {
    return 0;
  }
  const size =
    ((bytes[6] & 0x7f) << 21) |
    ((bytes[7] & 0x7f) << 14) |
    ((bytes[8] & 0x7f) << 7) |
    (bytes[9] & 0x7f);
  return Math.min(bytes.length, 10 + size);
}

const MPEG1_BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const MPEG2_BITRATES = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const MPEG1_RATES = [44_100, 48_000, 32_000];
const MPEG2_RATES = [22_050, 24_000, 16_000];
const MPEG25_RATES = [11_025, 12_000, 8_000];

function frameLength(bytes: Uint8Array, offset: number): number | null {
  if (offset + 4 > bytes.length || bytes[offset] !== 0xff || (bytes[offset + 1] & 0xe0) !== 0xe0) {
    return null;
  }

  const version = (bytes[offset + 1] >> 3) & 0x03;
  const layer = (bytes[offset + 1] >> 1) & 0x03;
  if (version === 1 || layer === 0) {
    return null;
  }

  if (layer !== 1) {
    return null;
  }

  const bitrateIndex = (bytes[offset + 2] >> 4) & 0x0f;
  const sampleIndex = (bytes[offset + 2] >> 2) & 0x03;
  if (bitrateIndex === 0 || bitrateIndex === 15 || sampleIndex === 3) {
    return null;
  }

  const bitrates = version === 3 ? MPEG1_BITRATES : MPEG2_BITRATES;
  const sampleRates = version === 3 ? MPEG1_RATES : version === 2 ? MPEG2_RATES : MPEG25_RATES;
  const samplesPerFrame = version === 3 ? 1152 : 576;
  const bitrate = bitrates[bitrateIndex];
  const sampleRate = sampleRates[sampleIndex];
  const padding = (bytes[offset + 2] >> 1) & 0x01;
  const length = Math.floor((samplesPerFrame / 8) * ((bitrate * 1000) / sampleRate)) + padding;
  return length >= 4 ? length : null;
}

export function splitMp3(bytes: Uint8Array, targetBytes = 5 * 1024 * 1024): Uint8Array[] {
  if (bytes.length <= targetBytes) {
    return [bytes];
  }

  const start = skipId3(bytes);
  const boundaries: number[] = [];
  let offset = start;
  while (offset + 4 <= bytes.length) {
    const length = frameLength(bytes, offset);
    if (!length || offset + length > bytes.length) {
      offset += 1;
      continue;
    }
    boundaries.push(offset);
    offset += length;
  }

  if (boundaries.length < 2) {
    return [bytes];
  }

  const chunks: Uint8Array[] = [];
  let chunkStart = boundaries[0];
  let nextBoundaryIndex = 1;

  while (nextBoundaryIndex < boundaries.length) {
    const candidate = boundaries[nextBoundaryIndex];
    if (candidate - chunkStart >= targetBytes) {
      chunks.push(bytes.slice(chunkStart, candidate));
      chunkStart = candidate;
    }
    nextBoundaryIndex += 1;
  }

  if (chunkStart < bytes.length) {
    chunks.push(bytes.slice(chunkStart));
  }

  return chunks.length > 0 ? chunks : [bytes];
}
