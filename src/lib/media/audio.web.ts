/* Audio decoding, analysis and processing for the media tools. Everything runs in the browser. */

export type Pcm = { channels: Float32Array[]; sampleRate: number };

export type AudioOp =
  | { kind: "speed"; factor: number }
  | { kind: "tempo"; factor: number }
  | { kind: "pitch"; semitones: number }
  | { kind: "reverse" }
  | { kind: "normalize"; peakDb: number }
  | { kind: "silence"; thresholdDb: number; minGap: number; keep: number; edgesOnly: boolean }
  | { kind: "channels"; to: "mono" | "stereo" | "swap" | "left" | "right" }
  | { kind: "resample"; rate: number };

/** Best guess at the file's native sample rate from its header bytes. */
export function nativeSampleRate(bytes: Uint8Array): number | null {
  const text = (start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length));
  const u32 = (offset: number) => (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
  if (text(0, 4) === "RIFF" && text(8, 4) === "WAVE") {
    for (let offset = 12; offset + 8 < bytes.length; ) {
      const id = text(offset, 4);
      const size = u32(offset + 4);
      if (id === "fmt ") return u32(offset + 12) || null;
      offset += 8 + size + (size & 1);
    }
    return null;
  }
  if (text(0, 4) === "fLaC") return ((bytes[18] << 12) | (bytes[19] << 4) | (bytes[20] >> 4)) || null;
  if (text(0, 4) === "OggS") return text(28, 7) === "\x01vorbis" ? u32(40) || null : text(28, 8) === "OpusHead" ? 48000 : null;
  let offset = 0;
  if (text(0, 3) === "ID3") offset = 10 + (((127 & bytes[6]) << 21) | ((127 & bytes[7]) << 14) | ((127 & bytes[8]) << 7) | (127 & bytes[9]));
  for (let i = offset, end = Math.min(bytes.length - 4, offset + 65536); i < end; i++) {
    if (bytes[i] !== 255 || (bytes[i + 1] & 224) !== 224) continue;
    const version = (bytes[i + 1] >> 3) & 3;
    const index = (bytes[i + 2] >> 2) & 3;
    if (version === 1 || index === 3 || ((bytes[i + 1] >> 1) & 3) === 0) continue;
    const base = [44100, 48000, 32000][index];
    return version === 3 ? base : version === 2 ? base / 2 : base / 4;
  }
  return null;
}

export async function decodeAudio(file: Blob): Promise<AudioBuffer> {
  const Ctx: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const bytes = await file.arrayBuffer();
  const rate = nativeSampleRate(new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 131072)));
  let context: AudioContext;
  try {
    context = rate && rate >= 3000 && rate <= 384000 ? new Ctx({ sampleRate: rate }) : new Ctx();
  } catch {
    context = new Ctx();
  }
  try {
    return await context.decodeAudioData(bytes);
  } finally {
    context.close();
  }
}

export function channelsOf(buffer: AudioBuffer): Float32Array[] {
  return Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
}

export function pcmOf(buffer: AudioBuffer): Pcm {
  return { channels: channelsOf(buffer).map((channel) => channel.slice()), sampleRate: buffer.sampleRate };
}

export function toAudioBuffer(pcm: Pcm): AudioBuffer | null {
  const length = pcm.channels[0]?.length ?? 0;
  if (!length) return null;
  const buffer = new AudioBuffer({ length, numberOfChannels: pcm.channels.length, sampleRate: pcm.sampleRate });
  pcm.channels.forEach((channel, index) => buffer.copyToChannel(channel as Float32Array<ArrayBuffer>, index));
  return buffer;
}

/** Min/max peak pairs for drawing a waveform. */
export function computePeaks(channels: Float32Array[], buckets: number, start = 0, end = channels[0]?.length ?? 0) {
  const min = new Float32Array(buckets);
  const max = new Float32Array(buckets);
  const span = Math.max(1, end - start);
  for (let bucket = 0; bucket < buckets; bucket++) {
    const from = start + Math.floor((bucket * span) / buckets);
    const to = Math.max(from + 1, start + Math.floor(((bucket + 1) * span) / buckets));
    let lo = 1;
    let hi = -1;
    for (const channel of channels) {
      const step = Math.max(1, Math.floor((to - from) / 2000));
      for (let index = from; index < to && index < channel.length; index += step) {
        const value = channel[index];
        if (value < lo) lo = value;
        if (value > hi) hi = value;
      }
    }
    min[bucket] = hi < lo ? 0 : lo;
    max[bucket] = hi < lo ? 0 : hi;
  }
  return { min, max };
}

export function formatTime(seconds: number, precise = false): string {
  if (!Number.isFinite(seconds)) return "-";
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - 60 * minutes;
  return `${minutes}:${(precise ? rest.toFixed(2) : Math.floor(rest).toString()).padStart(precise ? 5 : 2, "0")}`;
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds)) return "-";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours ? `${hours}:` : ""}${String(minutes).padStart(hours ? 2 : 1, "0")}:${(seconds % 60).toFixed(2).padStart(5, "0")}`;
}

export function levels(channels: Float32Array[]) {
  let peak = 0;
  let sum = 0;
  let count = 0;
  for (const channel of channels) {
    const step = Math.max(1, Math.floor(channel.length / 2e6));
    for (let index = 0; index < channel.length; index += step) {
      const value = Math.abs(channel[index]);
      if (value > peak) peak = value;
      sum += value * value;
      count++;
    }
  }
  const db = (value: number) => (value > 0 ? 20 * Math.log10(value) : -Infinity);
  return { peakDb: db(peak), rmsDb: db(Math.sqrt(sum / Math.max(1, count))) };
}

export type Id3Tags = {
  version: string;
  title?: string;
  artist?: string;
  album?: string;
  year?: string;
  genre?: string;
  track?: string;
  comment?: string;
  picture?: { mime: string; data: Uint8Array };
  other: [string, string][];
};

export function parseId3(bytes: Uint8Array): Id3Tags | null {
  if (bytes.length < 10 || bytes[0] !== 73 || bytes[1] !== 68 || bytes[2] !== 51) return null;
  const version = bytes[3];
  const size = ((127 & bytes[6]) << 21) | ((127 & bytes[7]) << 14) | ((127 & bytes[8]) << 7) | (127 & bytes[9]);
  const tags: Id3Tags = { version: `ID3v2.${version}`, other: [] };
  const names: Record<string, keyof Id3Tags> = { TIT2: "title", TPE1: "artist", TALB: "album", TYER: "year", TDRC: "year", TCON: "genre", TRCK: "track", COMM: "comment" };
  let offset = 10;
  if (64 & bytes[5]) offset += version === 4 ? ((127 & bytes[10]) << 21) | ((127 & bytes[11]) << 14) | ((127 & bytes[12]) << 7) | (127 & bytes[13]) : ((bytes[10] << 24) | (bytes[11] << 16) | (bytes[12] << 8) | bytes[13]) + 4;
  const end = Math.min(bytes.length, 10 + size);
  while (offset + 10 <= end) {
    const id = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const frameSize =
      version === 4
        ? ((127 & bytes[offset + 4]) << 21) | ((127 & bytes[offset + 5]) << 14) | ((127 & bytes[offset + 6]) << 7) | (127 & bytes[offset + 7])
        : (bytes[offset + 4] << 24) | (bytes[offset + 5] << 16) | (bytes[offset + 6] << 8) | bytes[offset + 7];
    const frame = bytes.subarray(offset + 10, offset + 10 + frameSize);
    offset += 10 + frameSize;
    if (frameSize <= 0 || !frame.length) continue;
    if (id === "APIC") {
      const encoding = frame[0];
      let index = 1;
      while (index < frame.length && frame[index] !== 0) index++;
      const mime = new TextDecoder("latin1").decode(frame.subarray(1, index));
      index += 2;
      if (encoding === 1 || encoding === 2) {
        while (index + 1 < frame.length && (frame[index] !== 0 || frame[index + 1] !== 0)) index += 2;
        index += 2;
      } else {
        while (index < frame.length && frame[index] !== 0) index++;
        index++;
      }
      tags.picture = { mime: mime || "image/jpeg", data: frame.slice(index) };
      continue;
    }
    if (id[0] !== "T" && id !== "COMM") continue;
    const encoding = frame[0];
    let body = frame.subarray(1);
    if (id === "COMM") body = body.subarray(3).subarray(body.subarray(3).indexOf(0) + (encoding === 1 || encoding === 2 ? 2 : 1));
    const decoder = new TextDecoder(encoding === 1 ? "utf-16" : encoding === 2 ? "utf-16be" : encoding === 3 ? "utf-8" : "latin1");
    const value = decoder.decode(body).replace(/\0+$/g, "").replace(/\0/g, " / ").trim();
    const key = names[id];
    if (key) (tags as Record<string, unknown>)[key] = value;
    else if (value) tags.other.push([id, value]);
  }
  return tags;
}

export function encodeWav(channels: Float32Array[], sampleRate: number, bits = 16, fadeIn = 0, fadeOut = 0): Uint8Array {
  const channelCount = channels.length;
  const frames = channels[0]?.length ?? 0;
  const bytesPerSample = bits / 8;
  const dataSize = frames * channelCount * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const text = (offset: number, value: string) => [...value].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, bits === 32 ? 3 : 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channelCount * bytesPerSample, true);
  view.setUint16(32, channelCount * bytesPerSample, true);
  view.setUint16(34, bits, true);
  text(36, "data");
  view.setUint32(40, dataSize, true);
  const inSamples = Math.round(fadeIn * sampleRate);
  const outSamples = Math.round(fadeOut * sampleRate);
  let offset = 44;
  for (let frame = 0; frame < frames; frame++) {
    let gain = 1;
    if (inSamples > 0 && frame < inSamples) gain = frame / inSamples;
    if (outSamples > 0 && frame >= frames - outSamples) gain = Math.min(gain, (frames - 1 - frame) / outSamples);
    for (let channel = 0; channel < channelCount; channel++) {
      const sample = Math.max(-1, Math.min(1, channels[channel][frame] * gain));
      if (bits === 32) {
        view.setFloat32(offset, sample, true);
      } else if (bits === 16) {
        view.setInt16(offset, sample < 0 ? 32768 * sample : 32767 * sample, true);
      } else {
        const value = Math.round(sample < 0 ? 8388608 * sample : 8388607 * sample);
        view.setUint8(offset, 255 & value);
        view.setUint8(offset + 1, (value >> 8) & 255);
        view.setUint8(offset + 2, (value >> 16) & 255);
      }
      offset += bytesPerSample;
    }
  }
  return new Uint8Array(buffer);
}

export function ensureDuration(video: HTMLVideoElement): Promise<number> {
  if (Number.isFinite(video.duration) && video.duration > 0) return Promise.resolve(video.duration);
  return new Promise<void>((resolve) => {
    const check = () => {
      if (!Number.isFinite(video.duration)) return;
      video.removeEventListener("durationchange", check);
      video.removeEventListener("timeupdate", check);
      resolve();
    };
    video.addEventListener("durationchange", check);
    video.addEventListener("timeupdate", check);
    video.currentTime = 1e101;
    setTimeout(check, 3000);
  }).then(() => {
    video.currentTime = 0;
    return Number.isFinite(video.duration) ? video.duration : 0;
  });
}

export function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.src = url;
    video.onloadedmetadata = () => void ensureDuration(video).then(() => resolve(video));
    video.onerror = () => reject(new Error("This browser can’t decode this video."));
  });
}

export function seek(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    const target = Math.max(0, Math.min(video.duration - 0.001, time));
    if (Math.abs(video.currentTime - target) < 5e-4 && video.readyState >= 2) {
      resolve();
      return;
    }
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    video.currentTime = target;
  });
}

export function grabFrame(video: HTMLVideoElement, width = video.videoWidth): HTMLCanvasElement {
  const height = Math.round((width / video.videoWidth) * video.videoHeight);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(video, 0, 0, width, height);
  return canvas;
}

export function toBlob(canvas: HTMLCanvasElement, type = "image/png", quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode"))), type, quality));
}

/* -------------------------------------------------------------------------- */
/* Processing                                                                 */
/* -------------------------------------------------------------------------- */

function mono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const out = new Float32Array(channels[0].length);
  for (const channel of channels) for (let index = 0; index < out.length; index++) out[index] += channel[index] / channels.length;
  return out;
}

function fadeEdges(channel: Float32Array, sampleRate: number) {
  const length = Math.min(Math.round(0.005 * sampleRate), channel.length >> 1);
  for (let index = 0; index < length; index++) {
    channel[index] *= index / length;
    channel[channel.length - 1 - index] *= index / length;
  }
}

/** Windowed-sinc resample: output is input stretched by `factor` (length / factor). */
function resample(channel: Float32Array, factor: number): Float32Array {
  const length = Math.max(1, Math.floor(channel.length / factor));
  const out = new Float32Array(length);
  const ratio = Math.min(1, 1 / factor);
  const width = Math.ceil(12 / ratio);
  for (let index = 0; index < length; index++) {
    const position = index * factor;
    const center = Math.floor(position);
    let sum = 0;
    let weights = 0;
    for (let tap = Math.max(0, center - width + 1); tap <= Math.min(channel.length - 1, center + width); tap++) {
      const distance = position - tap;
      const x = distance * ratio;
      const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
      const window = 0.5 + 0.5 * Math.cos((Math.PI * distance) / width);
      const weight = sinc * window;
      sum += channel[tap] * weight;
      weights += weight;
    }
    out[index] = weights ? sum / weights : 0;
  }
  return out;
}

/** WSOLA time stretch that keeps the pitch. */
function stretch(channels: Float32Array[], factor: number, sampleRate: number): Float32Array[] {
  const windowSize = Math.max(64, Math.round(0.046 * sampleRate) & -2);
  const hop = windowSize / 2;
  const analysisHop = hop * factor;
  const tolerance = Math.round(0.012 * sampleRate);
  const source = mono(channels);
  const window = Float32Array.from({ length: windowSize }, (_, index) => 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / windowSize));
  const starts: number[] = [];
  let previous = 0;
  for (let frame = 0; ; frame++) {
    const nominal = Math.round(frame * analysisHop);
    if (nominal + windowSize >= source.length) break;
    let start = nominal;
    if (frame > 0) {
      let best = -Infinity;
      for (let delta = -tolerance; delta <= tolerance; delta += 2) {
        const candidate = nominal + delta;
        if (candidate < 0 || candidate + hop >= source.length) continue;
        let correlation = 0;
        for (let index = 0; index < hop; index += 4) correlation += source[candidate + index] * source[previous + index];
        if (correlation > best) {
          best = correlation;
          start = candidate;
        }
      }
    }
    starts.push(start);
    previous = Math.min(source.length - hop - 1, start + hop);
  }
  const outLength = Math.max(1, Math.round(source.length / factor));
  return channels.map((channel) => {
    const sum = new Float32Array(outLength + windowSize);
    const weights = new Float32Array(outLength + windowSize);
    starts.forEach((start, frameIndex) => {
      const position = frameIndex * hop;
      for (let index = 0; index < windowSize && position + index < sum.length; index++) {
        sum[position + index] += channel[start + index] * window[index];
        weights[position + index] += window[index];
      }
    });
    for (let index = 0; index < sum.length; index++) if (weights[index] > 0.001) sum[index] /= weights[index];
    return sum.subarray(0, outLength).slice();
  });
}

export function applyAudioOp(pcm: Pcm, op: AudioOp): Pcm {
  const { channels, sampleRate } = pcm;
  switch (op.kind) {
    case "speed":
      return { channels: channels.map((channel) => resample(channel, op.factor)), sampleRate };
    case "tempo":
      return { channels: stretch(channels, op.factor, sampleRate), sampleRate };
    case "pitch": {
      const factor = 2 ** (op.semitones / 12);
      return { channels: stretch(channels, 1 / factor, sampleRate).map((channel) => resample(channel, factor)), sampleRate };
    }
    case "reverse":
      return { channels: channels.map((channel) => channel.slice().reverse()), sampleRate };
    case "normalize": {
      const peak = channels.reduce((highest, channel) => channel.reduce((inner, value) => Math.max(inner, Math.abs(value)), highest), 0);
      const gain = peak > 0 ? 10 ** (op.peakDb / 20) / peak : 1;
      return { channels: channels.map((channel) => channel.map((value) => value * gain)), sampleRate };
    }
    case "silence":
      return { channels: removeSilence(channels, sampleRate, op), sampleRate };
    case "channels":
      if (op.to === "mono") return { channels: [mono(channels)], sampleRate };
      if (op.to === "stereo") return { channels: channels.length === 1 ? [channels[0], channels[0].slice()] : channels.slice(0, 2), sampleRate };
      if (op.to === "swap") return { channels: channels.length > 1 ? [channels[1], channels[0]] : channels, sampleRate };
      return { channels: [op.to === "right" && channels.length > 1 ? channels[1] : channels[0]], sampleRate };
    case "resample":
      return op.rate === sampleRate ? pcm : { channels: channels.map((channel) => resample(channel, sampleRate / op.rate)), sampleRate: op.rate };
    default:
      return pcm;
  }
}

function removeSilence(channels: Float32Array[], sampleRate: number, op: Extract<AudioOp, { kind: "silence" }>): Float32Array[] {
  const block = Math.max(1, Math.round(0.01 * sampleRate));
  const source = mono(channels);
  const blocks = Math.ceil(source.length / block);
  const threshold = 10 ** (op.thresholdDb / 20);
  const loud = new Uint8Array(blocks);
  for (let index = 0; index < blocks; index++) {
    let energy = 0;
    const from = index * block;
    const to = Math.min(source.length, from + block);
    for (let sample = from; sample < to; sample++) energy += source[sample] * source[sample];
    loud[index] = +(Math.sqrt(energy / Math.max(1, to - from)) >= threshold);
  }
  const first = loud.indexOf(1);
  if (first < 0) return channels.map(() => new Float32Array(0));
  const last = loud.lastIndexOf(1);
  const keep = Math.round((op.keep * sampleRate) / block);
  const ranges: [number, number][] = [];
  if (op.edgesOnly) {
    ranges.push([Math.max(0, first - keep), Math.min(blocks, last + 1 + keep)]);
  } else {
    const minGap = Math.max(1, Math.round((op.minGap * sampleRate) / block));
    let start = Math.max(0, first - keep);
    let quiet = 0;
    for (let index = first; index <= last; index++) {
      if (loud[index]) {
        if (quiet >= minGap) {
          ranges.push([start, index - quiet + keep]);
          start = index - keep;
        }
        quiet = 0;
      } else quiet++;
    }
    ranges.push([start, Math.min(blocks, last + 1 + keep)]);
  }
  const spans = ranges.map(([from, to]) => [from * block, Math.min(source.length, to * block)] as [number, number]);
  const total = spans.reduce((sum, [from, to]) => sum + (to - from), 0);
  const edge = Math.round(0.004 * sampleRate);
  return channels.map((channel) => {
    const out = new Float32Array(total);
    let offset = 0;
    for (const [from, to] of spans) {
      const piece = channel.slice(from, to);
      if (spans.length > 1) fadeEdges(piece, sampleRate);
      out.set(piece, offset);
      offset += piece.length;
    }
    return out;
  });
}

export function joinClips(clips: Pcm[], rate: number, gap: number, crossfade: number): Float32Array[] {
  const channelCount = Math.max(...clips.map((clip) => clip.channels.length));
  const converted = clips.map((clip) => {
    const channels = clip.sampleRate === rate ? clip.channels : clip.channels.map((channel) => resample(channel, clip.sampleRate / rate));
    return Array.from({ length: channelCount }, (_, index) => channels[Math.min(index, channels.length - 1)]);
  });
  const gapSamples = gap > 0 ? 0 : Math.round(crossfade * rate);
  const silence = Math.round(Math.max(0, gap) * rate);
  let total = 0;
  converted.forEach((clip, index) => (total += clip[0].length - (index ? Math.min(gapSamples, clip[0].length, converted[index - 1][0].length) : 0) + (index ? silence : 0)));
  const out = Array.from({ length: channelCount }, () => new Float32Array(total));
  let offset = 0;
  converted.forEach((clip, index) => {
    const overlap = index ? Math.min(gapSamples, clip[0].length, converted[index - 1][0].length) : 0;
    offset += index ? silence - overlap : 0;
    for (let channel = 0; channel < channelCount; channel++) {
      const data = clip[channel];
      for (let sample = 0; sample < data.length; sample++) {
        if (sample < overlap) {
          const progress = (sample + 0.5) / overlap;
          out[channel][offset + sample] = out[channel][offset + sample] * Math.cos((progress * Math.PI) / 2) + data[sample] * Math.sin((progress * Math.PI) / 2);
        } else {
          out[channel][offset + sample] = data[sample];
        }
      }
    }
    offset += clip[0].length;
  });
  return out;
}
