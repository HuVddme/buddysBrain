import { useEffect, useRef } from "react";
import { X, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { documentUrl } from "../lib/chat";
import { youtubeEmbedUrl } from "../lib/youtube";
import type { Resource } from "../lib/types";
export default function SourcePanel({
  item,
  label,
  close,
}: {
  item: Resource;
  label?: string;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    selected.current?.scrollIntoView?.({ block: "nearest" });
    return () => el?.close();
  }, []);
  const video =
    item.media_type === "video" ? youtubeEmbedUrl(item.media_link) : null;
  const url = /^https?:\/\//i.test(item.media_link) ? item.media_link : "";
  function dismiss() {
    dialog.current?.close();
    close();
  }
  return (
    <dialog
      ref={dialog}
      aria-label={item.title}
      className="source-panel"
      onCancel={dismiss}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div>
        <header className="row">
          <h2>{item.title}</h2>
          <button className="icon-button" aria-label="Close" onClick={dismiss}>
            <X />
          </button>
        </header>
        {item.passages?.map((p) => (
          <figure
            key={p.citation}
            ref={p.citation === label ? selected : undefined}
            className={p.citation === label ? "highlight" : ""}
          >
            <figcaption>
              [{p.citation}]{p.page != null ? " · Page " + p.page : ""}
            </figcaption>
            <blockquote>{p.text}</blockquote>
          </figure>
        ))}
        {item.summary && (
          <>
            <h3>Saved summary</h3>
            <p>{item.summary}</p>
          </>
        )}
        {url && item.media_type === "document" && (
          <iframe
            loading="lazy"
            src={
              "https://docs.google.com/gview?url=" +
              encodeURIComponent(url) +
              "&embedded=true"
            }
            title="Document Preview"
          />
        )}
        {url && item.media_type === "image" && (
          <img src={url} alt={item.title} />
        )}
        {video && <iframe src={video} title="YouTube Video" allowFullScreen />}
        {item.media_type === "video" && !video && (
          <p>
            Preview unavailable for this video. Use Open Resource to view the
            original.
          </p>
        )}
        <div className="row">
          {url && (
            <a
              href={url}
              aria-label={"Open " + item.title + " in a new tab"}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open Resource <ArrowUpRight />
            </a>
          )}
          <Link
            className="btn btn-primary"
            to={documentUrl(item._id, item.title)}
            onClick={dismiss}
          >
            Ask about this
          </Link>
        </div>
      </div>
    </dialog>
  );
}
