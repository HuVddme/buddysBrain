import { useState, useEffect, type ReactNode } from "react";
import { ArrowUpRight, FileText } from "lucide-react";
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
export default function Welcome({
  children,
  scope,
  suggest,
}: {
  children: ReactNode;
  scope?: string;
  suggest: (s: string) => void;
}) {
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
    </section>
  );
}
