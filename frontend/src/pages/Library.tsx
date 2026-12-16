import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import {
  Bookmark,
  Plus,
  ArrowUpRight,
  FileText,
  FileVideo,
  Image,
  Newspaper,
  MessageSquare,
} from "lucide-react";
import { apiBaseUrl, serviceError } from "../lib/liveService";
import { documentUrl } from "../lib/chat";
import { useStudy } from "../lib/study";
import type { Resource } from "../lib/types";
import Buddy from "../components/Buddy";
import Answer from "../components/Answer";
import Practice from "../components/Practice";

type Page = { items: Resource[]; next_cursor: string | null };
function Materials() {
  const { study, update } = useStudy();
  const live = apiBaseUrl();
  const [resources, setResources] = useState<Resource[]>([]);
  const [cursor, setCursor] = useState("");
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [mine, setMine] = useState(false);
  useEffect(() => {
    if (!live) return;
    const abort = new AbortController();
    setLoading(true);
    setError("");
    axios
      .get<Page>(live + "/resources", {
        params: cursor ? { after: cursor } : {},
        signal: abort.signal,
        timeout: 15000,
      })
      .then(({ data }) => {
        if (abort.signal.aborted) return;
        setResources((prev) =>
          cursor ? [...prev, ...data.items] : data.items,
        );
        setNext(data.next_cursor);
      })
      .catch((err) => {
        if (!abort.signal.aborted) setError(serviceError(err));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [live, cursor, retry]);
  function toggle(item: Resource) {
    update((s) => ({
      ...s,
      collection: s.collection.some((r) => r._id === item._id)
        ? s.collection.filter((r) => r._id !== item._id)
        : [item, ...s.collection],
    }));
  }
  const groups = new Map<string, Resource[]>();
  for (const item of mine ? study.collection : resources) {
    const course = item.course?.trim() || "Other";
    if (!groups.has(course)) groups.set(course, []);
    groups.get(course)!.push(item);
  }
  return (
    <>
      <div className="row page-title">
        <h1>Library</h1>
        {live && (
          <Link to="/submit" className="btn btn-primary">
            <Plus />
            Add material
          </Link>
        )}
      </div>
      <div className="tabs">
        <button aria-pressed={!mine} onClick={() => setMine(false)}>
          All resources
        </button>
        <button aria-pressed={mine} onClick={() => setMine(true)}>
          My collections
        </button>
      </div>
      {Array.from(groups, ([course, items]) => (
        <section className="resource-group" key={course}>
          <h2>{course}</h2>
          {items.map((item) => {
            const Icon =
              {
                article: Newspaper,
                video: FileVideo,
                document: FileText,
                image: Image,
              }[item.media_type] || FileText;
            const saved = study.collection.some((r) => r._id === item._id);
            return (
              <div className="resource-row" key={item._id}>
                <Icon />
                <Link to={documentUrl(item._id, item.title)}>
                  <span>{item.title}</span>
                  <MessageSquare />
                  <span className="ask-label">Ask</span>
                </Link>
                {/^https?:\/\//i.test(item.media_link) && (
                  <a
                    href={item.media_link}
                    className="icon-button"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open original"
                    aria-label={"Open " + item.title}
                  >
                    <ArrowUpRight />
                  </a>
                )}
                <button
                  aria-pressed={saved}
                  title={
                    saved ? "Remove from collection" : "Save to collection"
                  }
                  aria-label={(saved ? "Remove " : "Save ") + item.title}
                  className="icon-button"
                  onClick={() => toggle(item)}
                >
                  <Bookmark fill={saved ? "currentColor" : "none"} />
                </button>
              </div>
            );
          })}
        </section>
      ))}
      {!mine && live && loading && (
        <div
          className="answer-skeleton"
          role="status"
          aria-label="Loading resources"
        >
          <span />
          <span />
          <span />
        </div>
      )}
      {!mine && live && error && (
        <div className="empty-panel">
          <Buddy mood="curious" />
          <p role="alert">{error}</p>
          <button
            className="btn btn-secondary"
            onClick={() => setRetry((r) => r + 1)}
          >
            Try again
          </button>
          <Link to="/ask">Sample lessons</Link>
        </div>
      )}
      {!mine && next && !loading && !error && (
        <button className="btn btn-secondary" onClick={() => setCursor(next)}>
          Load more
        </button>
      )}
      {!groups.size && (mine || !live || (!error && !loading)) && (
        <div className="empty-panel">
          <Buddy mood="curious" />
          <p>
            {mine
              ? "Bookmark a resource to save it here by course."
              : live
                ? "No resources yet."
                : "Live resources aren’t connected."}
          </p>
          <Link to="/ask">Sample lessons</Link>
        </div>
      )}
    </>
  );
}
export default function Library() {
  const [params] = useSearchParams();
  const {
    study: { answers },
  } = useStudy();
  return (
    <div className="content-page">
      {params.has("saved") ? (
        <>
          <div className="row page-title">
            <h1>Saved answers</h1>
            {!!answers.length && (
              <Practice
                cards={answers.map((a) => ({
                  question: a.question,
                  answer: a.text,
                }))}
              />
            )}
          </div>
          {answers.length ? (
            answers.map((answer) => (
              <div className="saved-item" key={answer.id}>
                <h2>{answer.question}</h2>
                <Answer answer={answer} answerId={answer.id} />
              </div>
            ))
          ) : (
            <div className="empty-panel">
              <Buddy mood="curious" />
              <p>Bookmark an answer to study it here.</p>
              <Link to={apiBaseUrl() ? "/ask?mode=live" : "/ask"}>
                {apiBaseUrl() ? "Ask live" : "Explore demo"}
              </Link>
            </div>
          )}
        </>
      ) : (
        <Materials />
      )}
    </div>
  );
}
