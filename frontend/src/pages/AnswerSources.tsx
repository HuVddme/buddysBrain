import { FileText, ChevronDown } from "lucide-react";
import type { Resource } from "../lib/types";

export default function AnswerSources({
  results,
  isError,
  retrievalNotice,
  onViewDetails,
}: {
  results: Resource[];
  isError?: boolean;
  retrievalNotice?: string;
  onViewDetails: (resource: Resource, trigger: HTMLButtonElement) => void;
}) {
  return (
    <>
      {retrievalNotice && (
        <p role="status" className="notice">
          {retrievalNotice}
        </p>
      )}
      {!!results.length && (
        <details className="answer-sources" open={isError}>
          <summary>
            Sources for this answer ({results.length})<ChevronDown />
          </summary>
          {results.map((item) => (
            <section key={item._id}>
              <div className="row">
                <button
                  className="source-link"
                  aria-label={"View details for " + item.title}
                  onClick={(e) => onViewDetails(item, e.currentTarget)}
                >
                  <FileText />
                  {item.title}
                </button>
                {/^https?:\/\//i.test(item.media_link) && (
                  <a
                    href={item.media_link}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View Resource
                  </a>
                )}
              </div>
              {item.passages?.length ? (
                item.passages.map((p) => (
                  <figure key={p.citation}>
                    <figcaption>
                      [{p.citation}] Original document passage
                      {p.page != null && " · Page " + p.page}
                    </figcaption>
                    <blockquote>{p.text}</blockquote>
                  </figure>
                ))
              ) : (
                <>
                  <small>Saved summary · not an original passage</small>
                  <p>{item.summary}</p>
                </>
              )}
              {isError && (
                <button
                  className="source-link"
                  onClick={(e) => onViewDetails(item, e.currentTarget)}
                >
                  {item.passages?.map((p) => "[" + p.citation + "]").join(" ")}{" "}
                  {item.title}
                </button>
              )}
            </section>
          ))}
        </details>
      )}
      {!results.length && !isError && !retrievalNotice && (
        <p className="notice">No internal resources matched this question.</p>
      )}
    </>
  );
}
