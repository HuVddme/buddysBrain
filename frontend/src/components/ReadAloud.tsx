import { useEffect, useRef, useState } from "react";
import { Pause, Play, Square, Volume2 } from "lucide-react";
import { apiBaseUrl } from "../lib/liveService";
import { browserText, claimReader, loadVoice } from "../lib/voice";

type Phase = "idle" | "loading" | "playing" | "paused" | "browser" | "error";
const rates = [1, 1.25, 1.5, 0.75];

export default function ReadAloud({
  text,
  signature,
  voice,
}: {
  text: string;
  signature?: string;
  voice?: string;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [rate, setRate] = useState(1);
  const controller = useRef<AbortController | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const remote = signature && apiBaseUrl();
  const native = window.speechSynthesis && window.SpeechSynthesisUtterance;

  useEffect(() => () => controller.current?.abort(), [text, signature]);

  function stop() {
    controller.current?.abort();
    controller.current = null;
    setPhase("idle");
  }

  function unavailable() {
    stop();
    setPhase("error");
  }

  function start() {
    const session = new AbortController();
    controller.current = session;
    claimReader(stop, session.signal);
    function fallback() {
      if (session.signal.aborted) return;
      const plain = browserText(text);
      if (!native || !plain) return unavailable();
      const speech = new SpeechSynthesisUtterance(plain);
      speech.onend = stop;
      speech.onerror = unavailable;
      session.signal.addEventListener("abort", () => {
        speech.onend = speech.onerror = null;
        window.speechSynthesis.cancel();
      });
      setPhase("browser");
      try {
        window.speechSynthesis.speak(speech);
      } catch {
        unavailable();
      }
    }
    if (!remote || !signature) return fallback();

    setPhase("loading");
    const audio = new Audio();
    player.current = audio;
    const request = new AbortController();
    const fail = () => {
      if (request.signal.aborted) return;
      request.abort();
      fallback();
    };
    const timeout = setTimeout(fail, 90_000);
    session.signal.addEventListener("abort", () => request.abort());
    request.signal.addEventListener("abort", () => {
      clearTimeout(timeout);
      audio.onplaying = audio.onpause = audio.onended = audio.onerror = null;
      audio.pause();
      audio.removeAttribute("src");
      player.current = null;
    });
    audio.onplaying = () => setPhase("playing");
    audio.onpause = () => setPhase("paused");
    audio.onended = stop;
    audio.onerror = fail;
    function play() {
      audio.playbackRate = rate;
      audio.play().catch((error) => {
        if (request.signal.aborted) return;
        // Some browsers require a second gesture after the network round trip.
        if (error?.name === "NotAllowedError") setPhase("paused");
        else fail();
      });
    }
    loadVoice(audio, text, signature, request.signal, play)
      .catch(fail)
      .finally(() => clearTimeout(timeout));
  }

  function cycleRate() {
    const next = rates[(rates.indexOf(rate) + 1) % rates.length];
    setRate(next);
    if (player.current) player.current.playbackRate = next;
  }

  if (!native && !remote) return null;
  if (phase === "idle" || phase === "error")
    return (
      <>
        <button
          title={
            remote
              ? "Read aloud with " + (voice || "Buddy") + " via ElevenLabs"
              : "Read aloud with browser voice"
          }
          aria-label="Read aloud"
          onClick={start}
        >
          <Volume2 />
        </button>
        {phase === "error" && (
          <span role="status">Audio unavailable. Try again later.</span>
        )}
      </>
    );

  const paused = phase === "paused";
  const label = paused ? "Resume reading" : "Pause reading";
  const controls = paused || phase === "playing";
  return (
    <div
      className="voice-controls"
      role="group"
      aria-label="Read aloud controls"
    >
      {controls && (
        <button
          title={label}
          aria-label={label}
          onClick={() => {
            const audio = player.current;
            if (!audio) return;
            if (paused)
              audio.play().catch(() => {
                if (player.current === audio) unavailable();
              });
            else audio.pause();
          }}
        >
          {paused ? <Play /> : <Pause />}
        </button>
      )}
      <button title="Stop reading" aria-label="Stop reading" onClick={stop}>
        <Square />
      </button>
      {controls && (
        <button
          title="Playback speed"
          aria-label={"Playback speed " + rate + "×"}
          onClick={cycleRate}
        >
          {rate}×
        </button>
      )}
      <span role="status">
        {phase === "browser" ? (
          "Browser voice"
        ) : phase === "loading" ? (
          "Loading audio…"
        ) : (
          <a href="https://elevenlabs.io/" target="_blank" rel="noreferrer">
            {voice === "Jessica" ? "Jessica · ElevenLabs" : "ElevenLabs"}
          </a>
        )}
      </span>
    </div>
  );
}
