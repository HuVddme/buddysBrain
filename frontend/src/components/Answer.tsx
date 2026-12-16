import { lazy, Suspense, useState, useEffect } from "react";
import { Bookmark, Check, Copy, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { useStudy } from "../lib/study";
import type { ChatMessage, Resource } from "../lib/types";
import ReadAloud from "./ReadAloud";
import Buddy from "./Buddy";
import AnswerSources from "../pages/AnswerSources";
import SourcePanel from "./SourcePanel";

const RichText = lazy(() => import("./RichText"));
export default function Answer({
  answer,
  answerId,
  regenerate,
}: {
  answer: ChatMessage;
  answerId: string;
  regenerate?: () => void;
}) {
  const { study, update } = useStudy();
  const [source, setSource] = useState<{
    item: Resource;
    trigger: HTMLButtonElement;
    label?: string;
  } | null>(null);
  const [copy, setCopy] = useState("");
  const saved = study.answers.some((item) => item.id === answerId);
  const { text, question, isError, results = [], streaming } = answer;
  useEffect(() => {
    if (!copy) return;
    const timer = setTimeout(() => setCopy(""), 2000);
    return () => clearTimeout(timer);
  }, [copy]);
  function toggle() {
    update((s) => ({
      ...s,
      answers: saved
        ? s.answers.filter((a) => a.id !== answerId)
        : [
            { ...answer, id: answerId, question: question || "Saved answer" },
            ...s.answers,
          ],
    }));
  }
  const labels = results.flatMap(
    (item) => item.passages?.map((p) => p.citation) || [],
  );
  const plain = <p>{text}</p>;
  return (
    <article
      role="article"
      className={"answer" + (isError ? " answer-error" : "")}
      aria-label={"Answer to: " + question}
    >
      <div className="answer-text">
        {isError ? (
          <>
            <Buddy mood="curious" />
            <p role="alert">{text}</p>
            <Link to="/ask">Explore demo</Link>
          </>
        ) : /[\x60$*#[\n_]/.test(text) ? (
          <Suspense fallback={plain}>
            <RichText
              text={text}
              labels={labels}
              onCitation={(label, trigger) => {
                const item = results.find((r) =>
                  r.passages?.some((p) => p.citation === label),
                );
                if (item) setSource({ item, trigger, label });
              }}
            />
          </Suspense>
        ) : (
          plain
        )}
      </div>
      {!streaming && (
        <AnswerSources
          results={results}
          retrievalNotice={answer.retrievalNotice}
          isError={isError}
          onViewDetails={(item, trigger) => setSource({ item, trigger })}
        />
      )}
      {!streaming && !isError && (
        <div className="answer-actions">
          <button
            title="Copy answer"
            aria-label="Copy answer"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                setCopy("Copied");
              } catch {
                setCopy("Select the answer to copy it.");
              }
            }}
          >
            {copy === "Copied" ? <Check /> : <Copy />}
          </button>
          <ReadAloud
            key={answerId}
            text={text}
            signature={answer.speech_signature}
            voice={answer.speech_voice}
          />
          {regenerate && (
            <button
              title="Regenerate"
              aria-label="Regenerate"
              onClick={regenerate}
            >
              <RotateCcw />
            </button>
          )}
          <button
            title={saved ? "Remove saved answer" : "Save answer"}
            aria-label={saved ? "Remove saved answer" : "Save answer"}
            aria-pressed={saved}
            onClick={toggle}
          >
            <Bookmark fill={saved ? "currentColor" : "none"} />
            {saved && "Saved"}
          </button>
          {copy && <span role="status">{copy}</span>}
        </div>
      )}
      {source && (
        <SourcePanel
          {...source}
          close={() => {
            setSource(null);
            source.trigger.focus({ preventScroll: true });
          }}
        />
      )}
    </article>
  );
}
