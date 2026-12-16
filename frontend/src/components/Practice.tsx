import { useRef, useEffect, useState } from "react";
import { X, Layers, ListChecks } from "lucide-react";
import { usePreferences } from "./preferences";
import Buddy, { Celebration } from "./Buddy";

type Card = { question: string; answer: string };
export default function Practice({ cards }: { cards: Card[] }) {
  const [mode, setMode] = useState<"Quiz" | "Flashcards" | null>(null);
  return (
    <>
      <div className="practice-actions">
        <button onClick={() => setMode("Flashcards")}>
          <Layers />
          Flashcards
        </button>
        <button onClick={() => setMode("Quiz")}>
          <ListChecks />
          Quiz
        </button>
      </div>
      {mode && (
        <Session mode={mode} cards={cards} close={() => setMode(null)} />
      )}
    </>
  );
}
function Session({
  mode,
  cards,
  close,
}: {
  mode: string;
  cards: Card[];
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [index, next] = useState(0);
  const [score, setScore] = useState(0);
  const [response, setResponse] = useState("");
  const [reveal, setReveal] = useState(false);
  const { playCompletion } = usePreferences();
  const current = cards[index];
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  function grade(correct: boolean) {
    if (correct) setScore(score + 1);
    next(index + 1);
    setReveal(false);
    setResponse("");
    if (index === cards.length - 1) playCompletion();
  }
  return (
    <dialog
      ref={ref}
      className="practice settings"
      aria-label={mode}
      onCancel={close}
    >
      <div>
        <div className="row">
          <strong>
            {mode} · {Math.min(cards.length, index + 1)} / {cards.length}
          </strong>
          <button
            aria-label="Close practice"
            className="icon-button"
            onClick={close}
          >
            <X />
          </button>
        </div>
        <div aria-live="polite" key={index} className="card-face">
          {current ? (
            <>
              <h2>{current.question}</h2>
              {mode === "Quiz" && (
                <textarea
                  autoFocus
                  aria-label="Your answer"
                  placeholder="Write your answer…"
                  rows={3}
                  value={response}
                  readOnly={reveal}
                  onChange={(e) => setResponse(e.target.value)}
                />
              )}
              {reveal ? (
                <>
                  <p>{current.answer}</p>
                  <div className="row">
                    <button
                      className="btn btn-secondary"
                      onClick={() => grade(false)}
                    >
                      Needs practice
                    </button>
                    <button
                      className="btn btn-primary"
                      onClick={() => grade(true)}
                    >
                      Got it
                    </button>
                  </div>
                </>
              ) : (
                <button
                  className="btn btn-primary"
                  onClick={() => setReveal(true)}
                >
                  {mode === "Quiz" ? "Compare answers" : "Flip card"}
                </button>
              )}
            </>
          ) : (
            <>
              <Celebration />
              <Buddy mood="celebrating" size="hero" />
              <h2>
                {score} of {cards.length} mastered
              </h2>
              <button className="btn btn-primary" onClick={close}>
                Done
              </button>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
