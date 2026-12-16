import { useState, useRef, type FormEvent } from "react";
import { UploadCloud, ArrowRight, FileText } from "lucide-react";
import type { Resource, IngestionJob } from "../lib/types";
import { Link, useSearchParams } from "react-router-dom";
import {
  apiBaseUrl,
  serviceError,
  uploadLimitBytes,
  LIVE_TIMEOUT_MS,
} from "../lib/liveService";
import axios from "axios";
import Buddy from "../components/Buddy";
import { usePreferences } from "../components/preferences";
import SubmittedPage from "./SubmittedPage";
import DocumentJob from "./DocumentJob";

function savedJob(jobId: string | null): IngestionJob | null {
  if (jobId && /^[a-f0-9-]{36}$/.test(jobId)) return { job_id: jobId };
  try {
    const saved = JSON.parse(sessionStorage.getItem("document-job") || "null");
    return saved?.apiBase === apiBaseUrl() &&
      /^[a-f0-9-]{36}$/.test(saved?.job?.job_id)
      ? saved.job
      : null;
  } catch {
    return null;
  }
}

const SubmitDocumentPage = () => {
  const { playCompletion } = usePreferences();
  const [params, setParams] = useSearchParams();
  const [mediaType, setMediaType] = useState("document");
  const [dragging, setDragging] = useState(false);
  const [description, setDescription] = useState("");
  const [courseName, setCourseName] = useState("");
  const [title, setTitle] = useState("");
  const [uploadLink, setUploadLink] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState<Resource | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [job, setJob] = useState(() => savedJob(params.get("job")));
  const busy = useRef(false);
  const API_BASE_URL = apiBaseUrl();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy.current || !API_BASE_URL) return;

    if (
      !mediaType ||
      !description.trim() ||
      !courseName.trim() ||
      !title.trim()
    ) {
      setError("Please fill out all fields.");
      return;
    }

    if ((mediaType === "article" || mediaType === "video") && !uploadLink) {
      setError("Please provide a link.");
      return;
    }

    if ((mediaType === "document" || mediaType === "image") && !uploadFile) {
      setError("Please upload a file.");
      return;
    }
    if (uploadFile && uploadFile.size > uploadLimitBytes()) {
      setError(
        API_BASE_URL === "/api"
          ? "Files must be 4 MB or smaller on this deployment."
          : "Files must be 10 MB or smaller.",
      );
      return;
    }

    setError("");
    busy.current = true;
    setSubmitting(true);

    try {
      if (mediaType === "article" || mediaType === "video") {
        const payload = {
          title,
          description,
          media_type: mediaType,
          media_link: uploadLink,
          course: courseName,
        };
        const { data } = await axios.post<Resource>(
          `${API_BASE_URL}/resources`,
          payload,
          { timeout: LIVE_TIMEOUT_MS },
        );
        setSubmitted(data);
        if (!data.duplicate) playCompletion();
      } else {
        const formData = new FormData();
        if (!uploadFile) return;
        formData.append("file", uploadFile);
        formData.append("title", title);
        formData.append("description", description);
        formData.append("course", courseName);

        const { data } = await axios.post<Resource | IngestionJob>(
          `${API_BASE_URL}/upload`,
          formData,
          {
            timeout: LIVE_TIMEOUT_MS,
          },
        );
        if ("job_id" in data) {
          setJob(data);
          setParams({ job: data.job_id }, { replace: true });
          try {
            sessionStorage.setItem(
              "document-job",
              JSON.stringify({
                apiBase: API_BASE_URL,
                job: { job_id: data.job_id },
              }),
            );
          } catch {
            /* Storage may be disabled. */
          }
          return;
        }
        setSubmitted(data);
        if (!data.duplicate) playCompletion();
      }
    } catch (err) {
      setError(serviceError(err));
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };

  function selectFile(file?: File) {
    setDragging(false);
    setError("");
    setUploadFile(null);
    if (!file) return;
    const match = file.name.match(/\.(pdf|docx|txt|png|jpe?g|webp|gif)$/i);
    if (!match || !file.size || file.size > uploadLimitBytes()) {
      setError(
        !file.size
          ? "Choose a file that isn’t empty."
          : !match
            ? "Choose a PDF, DOCX, TXT or supported image."
            : "Choose a file under " +
              (API_BASE_URL === "/api" ? 4 : 10) +
              " MB.",
      );
      return;
    }
    if (!title.trim() || title === uploadFile?.name.replace(/\.[^.]+$/, ""))
      setTitle(file.name.replace(/\.[^.]+$/, "").slice(0, 200));
    setMediaType(/^(pdf|docx|txt)$/i.test(match[1]) ? "document" : "image");
    setUploadFile(file);
  }

  if (!API_BASE_URL)
    return (
      <section className="empty-panel">
        <Buddy mood="curious" />
        <h1>Uploads are not enabled yet</h1>
        <p>
          You can explore the sample lessons now. Uploads will be available once
          the live service is connected.
        </p>
        <Link to="/ask">Explore demo</Link>
      </section>
    );

  return (
    <div className="submission-page">
      {job ? (
        <DocumentJob
          initialJob={job}
          apiBase={API_BASE_URL}
          onNewUpload={() => {
            setJob(null);
            setTitle("");
            setDescription("");
            setError("");
            setParams({}, { replace: true });
            setUploadFile(null);
            try {
              sessionStorage.removeItem("document-job");
            } catch {
              /* Storage may be disabled. */
            }
          }}
        />
      ) : submitted ? (
        <SubmittedPage
          resourceId={submitted._id}
          title={submitted.title || title}
          duplicate={submitted.duplicate}
          onNewUpload={() => {
            setSubmitted(null);
            setUploadFile(null);
            setTitle("");
            setDescription("");
            setUploadLink("");
          }}
        />
      ) : (
        <section className="content-page upload-page">
          <h1>Add a resource</h1>
          <form onSubmit={handleSubmit}>
            <fieldset disabled={submitting}>
              <div className="field">
                <label htmlFor="mediaType">Material</label>
                <select
                  id="mediaType"
                  value={mediaType}
                  onChange={(e) => {
                    setMediaType(e.target.value);
                    setUploadFile(null);
                    setUploadLink("");
                    setError("");
                  }}
                >
                  <option value="document">Document</option>
                  <option value="image">Image</option>
                  <option value="article">Article</option>
                  <option value="video">YouTube video</option>
                </select>
              </div>
              {mediaType === "article" || mediaType === "video" ? (
                <div className="field">
                  <label htmlFor="url">
                    {mediaType === "article" ? "Article URL" : "Video URL"}
                  </label>
                  <input
                    id="url"
                    type="url"
                    required
                    maxLength={2048}
                    value={uploadLink}
                    placeholder="https://"
                    onChange={(e) => setUploadLink(e.target.value)}
                  />
                </div>
              ) : (
                <label
                  className={"drop" + (dragging ? " dragging" : "")}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!submitting) selectFile(e.dataTransfer.files[0]);
                  }}
                >
                  <input
                    type="file"
                    aria-label={
                      mediaType === "document"
                        ? "Choose document"
                        : "Choose image"
                    }
                    accept={
                      mediaType === "document"
                        ? ".pdf,.docx,.txt"
                        : ".png,.jpg,.jpeg,.webp,.gif"
                    }
                    onChange={(e) => {
                      selectFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <UploadCloud />
                  <strong>{uploadFile?.name || "Drop a file or browse"}</strong>
                  <small>
                    {mediaType === "document"
                      ? "PDF, DOCX, TXT"
                      : "PNG, JPG, WebP, GIF"}{" "}
                    · {API_BASE_URL === "/api" ? 4 : 10} MB max
                  </small>
                </label>
              )}
              <div className="split">
                <div className="field">
                  <label htmlFor="title">Title</label>
                  <input
                    id="title"
                    required
                    maxLength={200}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="course">Course</label>
                  <input
                    id="course"
                    required
                    maxLength={200}
                    value={courseName}
                    onChange={(e) => setCourseName(e.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="description">Description</label>
                <textarea
                  id="description"
                  required
                  rows={3}
                  maxLength={4000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              {title.trim() && (
                <section className="preview" aria-label="Resource preview">
                  <FileText />
                  <div>
                    <h2>{title}</h2>
                    <small>{courseName}</small>
                    <p>{description}</p>
                  </div>
                </section>
              )}
              <div className="row publish">
                <p>
                  Everyone can see this resource. Only share material you have
                  permission to publish.
                </p>
                <button className="btn btn-primary" type="submit">
                  {submitting ? "Adding…" : "Add to library"}
                  <ArrowRight />
                </button>
              </div>
            </fieldset>
            {error && <p role="alert">{error}</p>}
            {submitting && (
              <div role="status" className="answer-skeleton">
                <span />
                <span />
              </div>
            )}
          </form>
        </section>
      )}
    </div>
  );
};
export default SubmitDocumentPage;
