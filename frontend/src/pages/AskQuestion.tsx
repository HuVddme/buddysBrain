import { useSearchParams } from "react-router-dom";
import { apiBaseUrl } from "../lib/liveService";
import DemoExplorer from "./DemoExplorer";
import LiveQuestion from "./LiveQuestion";

export default function AskQuestionPage() {
  const [params] = useSearchParams();
  return params.get("mode") === "live" && apiBaseUrl() ? (
    <LiveQuestion key={params.get("chat") || params.get("resource") || "new"} />
  ) : (
    <DemoExplorer />
  );
}
