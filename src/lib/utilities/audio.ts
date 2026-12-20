/* Small offline audio synthesis helpers: tones, noise, sweeps, DTMF and WAV encoding. */

export type Waveform = "sine" | "square" | "sawtooth" | "triangle";

const envelope = (index: number, length: number, sampleRate: number, edge = 0.004) => {
  const fade = Math.max(1, edge * sampleRate);
  return Math.min(1, index / fade, (length - 1 - index) / fade);
};

function waveform(type: Waveform, phase: number) {
  const t = phase % 1;
  switch (type) {
    case "square":
      return t < 0.5 ? 1 : -1;
    case "sawtooth":
      return 2 * t - 1;
    case "triangle":
      return 4 * Math.abs(t - 0.5) - 1;
    default:
      return Math.sin(2 * Math.PI * t);
  }
}

export function tone(type: Waveform, frequency: number, duration: number, sampleRate = 44100, volume = 0.3): Float32Array {
  const length = Math.max(1, Math.round(duration * sampleRate));
  const out = new Float32Array(length);
  for (let index = 0; index < length; index++) {
    out[index] = waveform(type, (index / sampleRate) * frequency) * volume * envelope(index, length, sampleRate);
  }
  return out;
}

export function noise(color: "white" | "pink" | "brown", duration: number, sampleRate = 44100, volume = 0.3, seed = 1): Float32Array {
  const length = Math.max(1, Math.round(duration * sampleRate));
  const out = new Float32Array(length);
  let state = seed >>> 0 || 1;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) / 0xffffffff) * 2 - 1;
  };
  let brown = 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let index = 0; index < length; index++) {
    const white = random();
    let sample = white;
    if (color === "pink") {
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      sample = (b0 + b1 + b2 + white * 0.1848) * 0.25;
    } else if (color === "brown") {
      brown = (brown + white * 0.05) * 0.995;
      sample = brown * 3;
    }
    out[index] = sample * volume * envelope(index, length, sampleRate, 0.01);
  }
  return out;
}

export function sweep(from: number, to: number, duration: number, sampleRate = 44100, volume = 0.3, logarithmic = true): Float32Array {
  const length = Math.max(1, Math.round(duration * sampleRate));
  const out = new Float32Array(length);
  let phase = 0;
  for (let index = 0; index < length; index++) {
    const progress = index / length;
    const frequency = logarithmic ? from * (to / from) ** progress : from + (to - from) * progress;
    phase += frequency / sampleRate;
    out[index] = Math.sin(2 * Math.PI * phase) * volume * envelope(index, length, sampleRate, 0.01);
  }
  return out;
}

const DTMF_ROWS = ["1", "2", "3", "A", "4", "5", "6", "B", "7", "8", "9", "C", "*", "0", "#", "D"];
const ROW_FREQ = [697, 770, 852, 941];
const COL_FREQ = [1209, 1336, 1477, 1633];

export function dtmf(digits: string, sampleRate = 44100, toneMs = 160, gapMs = 90, volume = 0.3): Float32Array {
  const toneLength = Math.round((toneMs / 1000) * sampleRate);
  const gapLength = Math.round((gapMs / 1000) * sampleRate);
  const keys = [...digits.toUpperCase()].filter((char) => DTMF_ROWS.includes(char));
  const out = new Float32Array(Math.max(1, keys.length * (toneLength + gapLength)));
  keys.forEach((key, keyIndex) => {
    const position = DTMF_ROWS.indexOf(key);
    const low = ROW_FREQ[Math.floor(position / 4)];
    const high = COL_FREQ[position % 4];
    const start = keyIndex * (toneLength + gapLength);
    for (let index = 0; index < toneLength; index++) {
      const time = index / sampleRate;
      out[start + index] = (Math.sin(2 * Math.PI * low * time) + Math.sin(2 * Math.PI * high * time)) * 0.5 * volume * envelope(index, toneLength, sampleRate);
    }
  });
  return out;
}

export function encodeWavBits(channels: Float32Array[], sampleRate = 44100, bits = 16): ArrayBuffer {
  const channelCount = Math.max(1, channels.length);
  const frames = channels[0]?.length ?? 0;
  const bytesPerSample = bits / 8;
  const dataSize = frames * channelCount * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeText = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index++) view.setUint8(offset + index, text.charCodeAt(index));
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channelCount * bytesPerSample, true);
  view.setUint16(32, channelCount * bytesPerSample, true);
  view.setUint16(34, bits, true);
  writeText(36, "data");
  view.setUint32(40, dataSize, true);
  let offset = 44;
  for (let frame = 0; frame < frames; frame++) {
    for (let channel = 0; channel < channelCount; channel++) {
      const sample = Math.max(-1, Math.min(1, channels[channel][frame] ?? 0));
      if (bits === 16) {
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      } else {
        view.setUint8(offset, Math.round((sample + 1) * 127.5));
        offset += 1;
      }
    }
  }
  return buffer;
}
