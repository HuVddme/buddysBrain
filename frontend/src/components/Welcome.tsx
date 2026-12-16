import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  BookOpen,
  Plus,
  X,
  History,
  MessageSquare,
  FileText,
} from "lucide-react";
import { apiBaseUrl } from "../lib/liveService";
import { readProgress } from "../lib/lessonProgress";
import { useStudy } from "../lib/study";
import { chatUrl } from "../lib/chat";
import { lessons } from "../demo/lessons";
import Buddy from "./Buddy";

const greeting = "What can Buddy do for you today?";
const accent = greeting.indexOf("Buddy");
function Greeting() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (media?.matches) {
      setN(greeting.length);
      return;
    }
    let i = 0;
    const timer = setInterval(() => {
      setN(++i);
      if (i === greeting.length) clearInterval(timer);
    }, 44);
    const finish = () => {
      clearInterval(timer);
      setN(greeting.length);
    };
    media?.addEventListener("change", finish);
    return () => {
      clearInterval(timer);
      media?.removeEventListener("change", finish);
    };
  }, []);
  return (
    <h1 className="typewriter" aria-label={greeting}>
      <span aria-hidden="true">
        {greeting.slice(0, Math.min(accent, n))}
        <em>{greeting.slice(accent, Math.min(accent + 5, n))}</em>
        {greeting.slice(accent + 5, n)}
        <i />
      </span>
    </h1>
  );
}
const tour = [
  [
    "Explore demo",
    "Choose a question in Sample lessons to see a saved answer and read its source.",
  ],
  [
    "Ask live",
    "Type a question or use the microphone. Select a citation to read the passage behind it.",
  ],
  [
    "Add a resource",
    "Share a document or link with the library. Open it in Library to ask about that resource alone.",
  ],
];
function Tour({ finish }: { finish: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="settings tour"
      aria-label="Meet Buddy: quick tour"
      onCancel={finish}
    >
      <div>
        <div className="row">
          <Buddy mood="curious" />
          <button
            className="icon-button"
            aria-label="Close tour"
            onClick={finish}
          >
            <X />
          </button>
        </div>
        <div aria-live="polite">
          <h2>{tour[step][0]}</h2>
          <p>{tour[step][1]}</p>
        </div>
        <div className="row">
          <button onClick={step ? () => setStep(step - 1) : finish}>
            {step ? "Back" : "Skip tour"}
          </button>
          <button
            className="btn btn-primary"
            onClick={
              step === 2 || !apiBaseUrl() ? finish : () => setStep(step + 1)
            }
          >
            {step === 2 || !apiBaseUrl() ? "Got it" : "Next"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
export default function Welcome({
  children,
  home,
  scope,
  suggest,
}: {
  children: ReactNode;
  home: boolean;
  scope?: string;
  suggest: (s: string) => void;
}) {
  const [params, setParams] = useSearchParams();
  const { study } = useStudy();
  const [progress] = useState(readProgress);
  const lesson = lessons.find((l) => l.id === progress.lastLesson);
  const recent = study.chats[0];
  const live = !!apiBaseUrl();
  return (
    <section className="welcome">
      <Buddy size="hero" />
      {scope ? (
        <h1 className="scope-title">
          <FileText />
          {scope}
        </h1>
      ) : (
        <Greeting />
      )}
      {children}
      {home ? (
        <div className="welcome-actions">
          <Link to="/ask">
            <BookOpen /> Explore demo
          </Link>
          {live && (
            <Link to="/submit">
              <Plus /> Add material
            </Link>
          )}
        </div>
      ) : (
        <div className="starters">
          {(scope
            ? [
                "Summarize the main ideas.",
                "What should I remember?",
                "Quiz me on this material.",
              ]
            : [
                "What makes a function continuous?",
                "How does a min-heap work?",
                "What is a trie?",
              ]
          ).map((q) => (
            <button key={q} onClick={() => suggest(q)}>
              {q}
              <ArrowUpRight />
            </button>
          ))}
        </div>
      )}
      {home && (lesson || recent) && (
        <div className="continue">
          {lesson && (
            <Link
              aria-label={"Continue where you left off · " + lesson.title}
              to={`/ask?lesson=${lesson.id}&question=${progress.lastQuestion ?? 0}`}
            >
              <History />
              <span>{lesson.title}</span>
              <progress
                aria-label="Lesson progress"
                max={lesson.questions.length}
                value={progress.viewed[lesson.id]?.length || 0}
              />
              <ArrowUpRight />
            </Link>
          )}
          {recent && live && (
            <Link to={chatUrl(recent.id)}>
              <MessageSquare />
              <span>{recent.title}</span>
              <ArrowUpRight />
            </Link>
          )}
        </div>
      )}
      {params.get("tour") === "1" && (
        <Tour finish={() => setParams({}, { replace: true })} />
      )}
    </section>
  );
}
