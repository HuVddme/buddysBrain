import { apiBaseUrl } from "./liveService";

// One active reader per tab. Starting another answer or opening the mic stops it.
let stopActive: (() => void) | undefined;
export function stopReading() {
  stopActive?.();
}
export function claimReader(stop: () => void, signal: AbortSignal) {
  stopReading();
  stopActive = stop;
  signal.addEventListener("abort", () => {
    if (stopActive === stop) stopActive = undefined;
  });
}

const cache = new Map<string, Blob>();
const mime = "audio/mpeg";

function waitFor(target: EventTarget, event: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const cleanup = () => {
      target.removeEventListener(event, ready);
      target.removeEventListener("error", fail);
      signal.removeEventListener("abort", fail);
    };
    function ready() {
      cleanup();
      resolve();
    }
    function fail() {
      cleanup();
      reject(new Error("Playback interrupted"));
    }
    target.addEventListener(event, ready);
    target.addEventListener("error", fail);
    signal.addEventListener("abort", fail);
  });
}

export async function loadVoice(
  audio: HTMLAudioElement,
  text: string,
  signature: string,
  signal: AbortSignal,
  play: () => void,
) {
  function attach(source: Blob | MediaSource) {
    signal.throwIfAborted();
    const url = URL.createObjectURL(source);
    signal.addEventListener("abort", () => URL.revokeObjectURL(url));
    audio.src = url;
    play();
  }

  const cached = cache.get(signature);
  if (cached) return attach(cached);

  const response = await fetch(apiBaseUrl() + "/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, signature }),
    signal,
  });
  if (!response.ok || !response.headers.get("content-type")?.startsWith(mime))
    throw new Error("Voice unavailable");

  let clip: Blob;
  if (response.body && window.MediaSource?.isTypeSupported(mime)) {
    // Begin listening before generation finishes. Save only complete audio.
    const source = new MediaSource();
    const open = waitFor(source, "sourceopen", signal);
    attach(source);
    await open;
    const buffer = source.addSourceBuffer(mime);
    const reader = response.body.getReader();
    const chunks: BlobPart[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      signal.throwIfAborted();
      const chunk = value.slice();
      buffer.appendBuffer(chunk);
      await waitFor(buffer, "updateend", signal);
      chunks.push(chunk);
    }
    source.endOfStream();
    clip = new Blob(chunks, { type: mime });
  } else {
    clip = await response.blob();
    if (clip.size) attach(clip);
  }
  signal.throwIfAborted();
  if (!clip.size) throw new Error("Empty voice response");
  cache.set(signature, clip);
  if (cache.size > 5) cache.delete(cache.keys().next().value!);
}

export function browserText(text: string) {
  return text
    .replace(/\x60{3}[\s\S]*?(?:\x60{3}|$)/g, " ")
    .replace(/\[P\d+(?:[\s,;:·–—-][^\]\n]*)?\]/g, "")
    .replace(/!?\[([^\]\n]+)\]\(https?:\/\/[^)\n]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/^[ \t]*(?:#{1,6}|[-*+>])\s+/gm, "")
    .replace(/(\*\*|__|\*|_)(\S[^\n]*?)\1/g, "$2")
    .replace(/\x60/g, "")
    .replace(/\s+([.,!?;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
