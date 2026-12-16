import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import ReadAloud from "./ReadAloud";
import { stopReading } from "../lib/voice";

const text = "A **queue** is first in, first out [P1].";
const button = (name) => screen.getByRole("button", { name });
const read = () => fireEvent.click(button("Read aloud"));
const audio = [];
const mp3 = () =>
  new Response("audio", { headers: { "Content-Type": "audio/mpeg" } });
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  vi.stubEnv("VITE_ENABLE_LIVE", "true");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async () => mp3()),
  );
  vi.stubGlobal("speechSynthesis", undefined);
  vi.stubGlobal("MediaSource", undefined);
  vi.stubGlobal(
    "Audio",
    class {
      constructor() {
        audio.push(this);
      }
      play = vi.fn(async () => this.onplaying?.());
      pause = vi.fn(() => this.onpause?.());
      removeAttribute = vi.fn();
    },
  );
  URL.createObjectURL = vi.fn(() => "blob:audio");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  audio.length = 0;
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function enableBrowserVoice() {
  vi.stubGlobal("speechSynthesis", { speak: vi.fn(), cancel: vi.fn() });
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      constructor(value) {
        this.text = value;
      }
    },
  );
}

test("only requests signed audio on click and replays the clip without another request", async () => {
  render(<ReadAloud text={text} signature="answer1" />);
  expect(fetch).not.toHaveBeenCalled();
  expect(button("Read aloud").title).toBe("Read aloud");
  read();
  await screen.findByRole("button", { name: "Pause reading" });
  const controls = screen.getByRole("group", { name: "Read aloud controls" });
  expect(controls.textContent).toBe("1×");
  expect(controls.querySelector("a")).toBeNull();
  expect(fetch).toHaveBeenCalledWith(
    "/api/speech",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ text, signature: "answer1" }),
    }),
  );
  fireEvent.click(button("Pause reading"));
  fireEvent.click(button("Playback speed 1×"));
  expect(audio[0].playbackRate).toBe(1.25);
  fireEvent.click(button("Resume reading"));
  expect(audio[0].play).toHaveBeenCalledTimes(2);
  fireEvent.click(button("Stop reading"));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:audio");
  read();
  expect(fetch).toHaveBeenCalledTimes(1);
  act(() => audio[1].onended());
  expect(button("Read aloud")).toBeTruthy();
});

test("a provider limit switches to browser speech without speaking markdown or citations", async () => {
  enableBrowserVoice();
  fetch.mockResolvedValue(new Response(null, { status: 429 }));
  render(<ReadAloud text={text} signature="limited" />);
  read();
  await vi.waitFor(() => expect(speechSynthesis.speak).toHaveBeenCalledOnce());
  expect(screen.getByRole("group").textContent).toBe("");
  expect(speechSynthesis.speak.mock.calls[0][0].text).toBe(
    "A queue is first in, first out.",
  );
  fireEvent.click(button("Stop reading"));
  expect(speechSynthesis.cancel).toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("older answers use the browser without an external request", () => {
  enableBrowserVoice();
  render(<ReadAloud text={text} />);
  read();
  expect(speechSynthesis.speak).toHaveBeenCalledOnce();
  expect(fetch).not.toHaveBeenCalled();
});

test("starting another answer, recording or leaving cancels the pending request without fallback", async () => {
  enableBrowserVoice();
  const pending = [];
  fetch.mockImplementation(
    () => new Promise((resolve) => pending.push(resolve)),
  );
  const { unmount } = render(
    <>
      <ReadAloud text={text} signature="a" />
      <ReadAloud text="Next" signature="b" />
    </>,
  );
  fireEvent.click(screen.getAllByRole("button", { name: "Read aloud" })[0]);
  read();
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  act(() => stopReading());
  expect(fetch.mock.calls[1][1].signal.aborted).toBe(true);
  fireEvent.click(screen.getAllByRole("button", { name: "Read aloud" })[0]);
  unmount();
  expect(fetch.mock.calls[2][1].signal.aborted).toBe(true);
  await act(async () =>
    pending.forEach((resolve) => resolve(new Response(null, { status: 503 }))),
  );
  expect(speechSynthesis.speak).not.toHaveBeenCalled();
});

test("shows a useful error when neither voice works", async () => {
  fetch.mockRejectedValue(new Error("connection failed"));
  render(<ReadAloud text={text} signature="failed" />);
  read();
  expect(await screen.findByText(/Audio unavailable/)).toBeTruthy();
  expect(button("Read aloud")).toBeTruthy();
});

test("the streamed player can start before the last chunk and replay the completed clip", async () => {
  let stream;
  const body = new ReadableStream({
    start(controller) {
      stream = controller;
    },
  });
  fetch.mockResolvedValue(
    new Response(body, { headers: { "Content-Type": "audio/mpeg" } }),
  );
  const append = vi.fn();
  const end = vi.fn();
  vi.stubGlobal(
    "MediaSource",
    class extends EventTarget {
      static isTypeSupported = () => true;
      addSourceBuffer() {
        const buffer = new EventTarget();
        buffer.appendBuffer = (chunk) => {
          append(chunk);
          queueMicrotask(() => buffer.dispatchEvent(new Event("updateend")));
        };
        return buffer;
      }
      endOfStream = end;
    },
  );
  URL.createObjectURL.mockImplementationOnce((source) => {
    queueMicrotask(() => source.dispatchEvent(new Event("sourceopen")));
    return "blob:stream";
  });
  render(<ReadAloud text={text} signature="stream" />);
  read();
  await screen.findByRole("button", { name: "Pause reading" });
  await act(async () => stream.enqueue(new Uint8Array([1, 2])));
  expect(append).toHaveBeenCalledOnce();
  expect(end).not.toHaveBeenCalled();
  await act(async () => {
    stream.enqueue(new Uint8Array([3]));
    stream.close();
  });
  expect(end).toHaveBeenCalledOnce();
  act(() => audio[0].onended());
  read();
  expect(URL.createObjectURL.mock.calls[1][0].size).toBe(3);
  expect(fetch).toHaveBeenCalledOnce();
});
