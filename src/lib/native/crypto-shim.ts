/**
 * Minimal native stand-in for Node's `crypto` module.
 *
 * node-forge statically requires `crypto` whenever it detects a Node runtime,
 * but One's native runtime has no Node built-ins. Aliasing `crypto` to this
 * module for native builds lets node-forge use its pure-JavaScript paths while
 * still drawing random bytes from the runtime's secure random source.
 */

type RandomSource = {
  getRandomValues<T extends ArrayBufferView>(array: T): T;
};

function getRandomSource(): RandomSource {
  const source = (globalThis as { crypto?: RandomSource }).crypto;
  if (!source?.getRandomValues) {
    throw new Error("A secure random source is unavailable on this platform");
  }
  return source;
}

function randomBytesSync(size: number): string {
  const bytes = new Uint8Array(size);
  getRandomSource().getRandomValues(bytes);
  let result = "";
  for (const byte of bytes) result += String.fromCharCode(byte);
  return result;
}

/** node-forge calls `.toString("binary")`, so a binary string is enough here. */
export function randomBytes(
  size: number,
  callback?: (error: Error | null, bytes?: string) => void,
): string | undefined {
  try {
    const bytes = randomBytesSync(size);
    if (callback) {
      queueMicrotask(() => callback(null, bytes));
      return;
    }
    return bytes;
  } catch (error) {
    if (callback) {
      queueMicrotask(() => callback(error as Error));
      return;
    }
    throw error;
  }
}

export default { randomBytes };
