const STOP = new Set(
  "a an and are as at be but by for from has have he her his i in is it its of on or our she that the their them they this to was we were will with you your not no so if do does did can could would should what which who whom how when where why all any been being into than then there these those up out over just about also only more most other some such very".split(
    " ",
  ),
);

function segmenter(granularity: "grapheme" | "word" | "sentence") {
  return typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity }) : null;
}

function countGraphemes(text: string): number {
  const seg = segmenter("grapheme");
  if (!seg) return [...text].length;
  let n = 0;
  for (const _ of seg.segment(text)) n++;
  return n;
}

export function analyzeText(text: string, { wpm = 238, speakWpm = 150 }: { wpm?: number; speakWpm?: number } = {}) {
  const wordSeg = segmenter("word");
  const words: string[] = [];
  if (wordSeg) {
    for (const s of wordSeg.segment(text)) {
      if (s.isWordLike) words.push(s.segment);
    }
  } else {
    words.push(...(text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []));
  }

  const freq = new Map<string, number>();
  let longestWord = "";
  let totalWordChars = 0;
  for (const w of words) {
    const low = w.toLowerCase();
    freq.set(low, (freq.get(low) ?? 0) + 1);
    if (w.length > longestWord.length) longestWord = w;
    totalWordChars += w.length;
  }

  let sentences = 0;
  const trimmed = text.trim();
  if (trimmed) {
    const sentSeg = segmenter("sentence");
    if (sentSeg) {
      for (const s of sentSeg.segment(trimmed)) {
        if (/[\p{L}\p{N}]/u.test(s.segment)) sentences++;
      }
    } else {
      sentences = trimmed.split(/(?<=[.!?…])\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;
    }
  }

  const topWords = [...freq.entries()]
    .filter(([w]) => !STOP.has(w) && w.length > 1 && !/^\d+$/.test(w))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 12);

  return {
    characters: countGraphemes(text),
    charactersNoSpaces: countGraphemes(text.replace(/\s+/g, "")),
    words: words.length,
    uniqueWords: freq.size,
    sentences,
    paragraphs: trimmed ? trimmed.split(/\n\s*\n/).filter((p) => p.trim()).length : 0,
    lines: text ? text.split(/\r?\n/).length : 0,
    bytes: new TextEncoder().encode(text).length,
    readingTimeMin: words.length / wpm,
    speakingTimeMin: words.length / speakWpm,
    avgSentenceWords: sentences ? words.length / sentences : 0,
    avgWordLength: words.length ? totalWordChars / words.length : 0,
    longestWord,
    topWords,
  };
}

export function formatMinutes(min: number): string {
  if (min === 0) return "0 sec";
  if (min < 1) return `${Math.max(1, Math.round(60 * min))} sec`;
  const m = Math.floor(min);
  const s = Math.round((min - m) * 60);
  return s ? `${m} min ${s} sec` : `${m} min`;
}
