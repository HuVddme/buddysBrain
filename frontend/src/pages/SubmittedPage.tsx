import { documentUrl } from "../lib/chat";
import { Link } from "react-router-dom";
import { ArrowRight as FiArrowRight, Plus as FiPlus } from "lucide-react";
import Buddy, { Celebration } from "../components/Buddy";
import { Button } from "../components/ui";

export default function SubmittedPage({
  resourceId,
  title = "",
  duplicate = false,
  onNewUpload,
}: {
  resourceId?: string;
  title?: string;
  duplicate?: boolean;
  onNewUpload: () => void;
}) {
  return (
    <section className="completion-card">
      {!duplicate && <Celebration />}
      <Buddy mood="celebrating" size="hero" />

      <h1>{duplicate ? "Already in the library" : "Resource saved"}</h1>
      <p className="completion-title">
        {title
          ? `"${title}" is in the library.`
          : "Your resource is in the library."}
      </p>
      <p className="muted">
        {duplicate
          ? "This file was already added. We kept the existing resource without creating a duplicate."
          : "Processing is complete. Search indexing may take a short time to catch up."}
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link to={documentUrl(resourceId, title)} className="btn btn-primary">
          Ask Buddy
          <FiArrowRight aria-hidden="true" />
        </Link>
        <Button variant="secondary" onClick={onNewUpload}>
          <FiPlus aria-hidden="true" />
          Submit Another
        </Button>
      </div>
    </section>
  );
}
