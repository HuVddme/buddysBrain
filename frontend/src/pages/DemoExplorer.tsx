import { useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Download, ArrowRight, Check, Bookmark } from "lucide-react";
import { lessons, lessonPassages } from "../demo/lessons";
import Buddy, { Celebration } from "../components/Buddy";
import Practice from "../components/Practice";
import { useLessonProgress } from "../lib/lessonProgress";
import { usePreferences } from "../components/preferences";
import { useStudy } from "../lib/study";
import { apiBaseUrl } from "../lib/liveService";

export default function DemoExplorer() {
  const { progress, markViewed } = useLessonProgress();
  const { playCompletion } = usePreferences();
  const { study, update } = useStudy();
  const [celebrating, setCelebrating] = useState("");
  const [params, setParams] = useSearchParams();
  const lesson =
    lessons.find((item) => item.id === params.get("lesson")) || lessons[0];
  const selected = params.has("question") ? Number(params.get("question")) : -1;
  const current = lesson.questions[selected];
  const passages = lessonPassages(lesson);
  const explored = progress.viewed[lesson.id] || [];
  const nextLesson = lessons[lessons.indexOf(lesson) + 1];
  const id = "lesson-" + lesson.id + "-" + selected;
  const saved = study.answers.some((a) => a.id === id);
  function choose(index: number) {
    setParams(
      { lesson: lesson.id, question: String(index) },
      { replace: true },
    );
    if (markViewed(lesson.id, index)) {
      setCelebrating(lesson.id);
      playCompletion();
    }
  }
  function selectLesson(lesson: string) {
    setParams({ lesson }, { replace: true });
    setCelebrating("");
  }
  function bookmark() {
    update((s) => ({
      ...s,
      answers: saved
        ? s.answers.filter((a) => a.id !== id)
        : [
            {
              id,
              question: current.question,
              text: current.answer,
              sender: "buddy",
              retrievalNotice: "Sample lesson · " + lesson.title,
            },
            ...s.answers,
          ],
    }));
  }
  return (
    <section className="content-page lessons" aria-label="Sample lesson demo">
      <div className="row page-title">
        <h1>Sample lessons</h1>
        {apiBaseUrl() ? (
          <Link to="/ask?mode=live">
            Ask live <ArrowRight />
          </Link>
        ) : (
          <button disabled>Ask live</button>
        )}
      </div>
      <div className="tabs">
        {lessons.map((item) => (
          <button
            key={item.id}
            aria-label={item.course + " " + item.title}
            aria-pressed={item === lesson}
            onClick={() => selectLesson(item.id)}
          >
            {item.title}
          </button>
        ))}
      </div>
      <div className="lesson" key={lesson.id}>
        <div className="row">
          <h2>{lesson.title}</h2>
          <a
            className="icon-button"
            href={lesson.url}
            download={lesson.id + ".txt"}
            title="Download sample notes"
            aria-label="Download sample notes"
          >
            <Download />
          </a>
        </div>
        <div className="progress">
          <progress
            aria-label="Lesson progress"
            max={lesson.questions.length}
            value={explored.length}
          />
          {explored.length} / {lesson.questions.length}
        </div>
        <div className="suggested-questions">
          {lesson.questions.map((q, i) => (
            <button
              key={q.question}
              aria-pressed={selected === i}
              onClick={() => choose(i)}
            >
              {q.question}
              {explored.includes(i) ? <Check /> : <ArrowRight />}
            </button>
          ))}
        </div>
        {current && (
          <article
            className="demo-answer"
            aria-label={current.question}
            key={id}
            aria-live="polite"
          >
            <div className="row">
              <strong>Saved sample answer</strong>
              <button
                className="icon-button"
                aria-label={saved ? "Remove saved answer" : "Save answer"}
                aria-pressed={saved}
                onClick={bookmark}
              >
                <Bookmark fill={saved ? "currentColor" : "none"} />
              </button>
            </div>
            <p>{current.answer}</p>
            <details>
              <summary>Supporting passages</summary>
              {current.passages.map((n) => (
                <blockquote key={n}>{passages[n - 1]}</blockquote>
              ))}
            </details>
          </article>
        )}
        <details className="notes">
          <summary>Read lesson notes</summary>
          {passages.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </details>
        <Practice cards={lesson.questions} />
        {explored.length === lesson.questions.length && (
          <section className="lesson-complete" aria-label="Lesson complete">
            {celebrating === lesson.id && <Celebration />}
            <Buddy mood="celebrating" />
            <strong>Lesson complete</strong>
            {nextLesson ? (
              <button onClick={() => selectLesson(nextLesson.id)}>
                Next lesson <ArrowRight />
              </button>
            ) : (
              <Link to="/">Home</Link>
            )}
          </section>
        )}
      </div>
    </section>
  );
}
