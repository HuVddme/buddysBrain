import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowUp, Mic, Square, FileText, CornerDownRight } from "lucide-react";
import { apiBaseUrl, serviceError } from "../lib/liveService";
import { searchWithStream } from "../lib/searchStream";
import { useSpeechInput } from "../lib/useSpeechInput";
import { usePreferences } from "../components/preferences";
import { useStudy } from "../lib/study";
import { chatUrl, readDraft, saveDraft, rememberChat } from "../lib/chat";
import type { ChatMessage } from "../lib/types";
import Buddy from "../components/Buddy";
import Welcome from "../components/Welcome";
import Answer from "../components/Answer";

const followups = ["Explain simply", "Show an example", "Quiz me"];
export default function LiveQuestion() {
  const [params] = useSearchParams();
  const { study, update, connected } = useStudy();
  const navigate = useNavigate();
  const { playCompletion } = usePreferences();
  const chatId = params.get("chat");
  const chat = study.chats.find((c) => c.id === chatId);
  const resourceId = chat?.resourceId || params.get("resource") || undefined;
  const resourceTitle = resourceId
    ? chat?.resourceTitle || params.get("title") || "Selected resource"
    : undefined;
  const key = chat?.id || resourceId || "new";
  const [question, setQuestion] = useState(() => readDraft(key));
  const speech = useSpeechInput(setQuestion);
  const [messages, setMessages] = useState<ChatMessage[]>(chat?.messages || []);
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const live = apiBaseUrl();
  const started = messages.length > 0;
  const last = messages.at(-1);
  useEffect(() => () => pending.current?.abort(), []);
  useLayoutEffect(() => {
    const area = input.current;
    if (area) {
      area.style.height = "auto";
      area.style.height = area.scrollHeight + "px";
    }
    if (!busy) saveDraft(key, question);
  }, [key, question, busy, started]);
  useLayoutEffect(() => {
    const el = thread.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);
  function fill(value: string) {
    setQuestion(value);
    input.current?.focus();
  }
  async function submit(value: string, previousQuestion?: string) {
    const query = value.trim();
    if (
      !previousQuestion &&
      !last?.isError &&
      last?.sender === "buddy" &&
      last.question !== query
    ) {
      previousQuestion = followups.includes(last.question || "")
        ? last.previousQuestion
        : last.question;
    }
    if (!live || pending.current || !query || speech.busy) return;
    const abort = new AbortController();
    pending.current = abort;
    setBusy(true);
    pinned.current = true;
    saveDraft(key, question || query);
    const user: ChatMessage = { sender: "user", text: query };
    const base = [...messages, user];
    const seed: ChatMessage = {
      id: crypto.randomUUID(),
      sender: "buddy",
      text: "",
      question: query,
      previousQuestion,
    };
    setMessages(base);
    setQuestion("");
    function fail(message: string, extra: Partial<ChatMessage> = {}) {
      setMessages([
        ...base,
        { ...seed, ...extra, isError: true, text: message },
      ]);
      setQuestion(question || query);
    }
    try {
      const data = await searchWithStream(
        live,
        query,
        abort.signal,
        (partial) => {
          setMessages([
            ...base,
            {
              ...seed,
              streaming: true,
              text: partial.summary || "",
              results: partial.results,
            },
          ]);
        },
        {
          ...(resourceId ? { resource_id: resourceId } : {}),
          ...(previousQuestion ? { previous_question: previousQuestion } : {}),
        },
      );
      if (abort.signal.aborted) return;
      const evidence = {
        results: data.results,
        retrievalNotice: data.retrieval_notice,
      };
      if (data.answer_status === "unavailable") {
        fail(
          (data.error?.message || "AI could not generate an answer.") +
            (data.results.length
              ? " Retrieved sources are available below."
              : ""),
          evidence,
        );
        return;
      }
      if (!data.summary?.trim() || !Array.isArray(data.results)) {
        fail("The answer was incomplete. Try again.");
        return;
      }
      const completed = [
        ...base,
        {
          ...seed,
          ...evidence,
          text: data.summary,
          speech_signature: data.speech_signature,
          speech_voice: data.speech_voice,
        },
      ];
      setMessages(completed);
      saveDraft(key, "");
      const id = chat?.id || crypto.randomUUID();
      const title = chat?.title || query.replace(/\s+/g, " ").slice(0, 80);
      update((s) => ({
        ...s,
        chats: rememberChat(
          { id, title, messages: completed, resourceId, resourceTitle },
          s.chats,
        ),
      }));
      if (!chat && connected) navigate(chatUrl(id), { replace: true });
      playCompletion();
    } catch (error) {
      if (!abort.signal.aborted) fail(serviceError(error));
    } finally {
      pending.current = null;
      if (!abort.signal.aborted) setBusy(false);
    }
  }
  const composer = live && (
    <div className="composer-wrap">
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(question);
        }}
      >
        <textarea
          id="question"
          aria-label="Your question"
          ref={input}
          rows={1}
          maxLength={2000}
          value={question}
          disabled={busy || speech.busy}
          placeholder={
            started
              ? "Ask a follow-up…"
              : resourceId
                ? "Ask about this resource…"
                : "Ask Buddy anything…"
          }
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              void submit(question);
            }
          }}
        />
        <button
          type="button"
          className={"icon-button mic" + (speech.busy ? " active" : "")}
          disabled={busy || !speech.supported || speech.phase === "stopping"}
          aria-label={speech.busy ? "Stop recording" : "Start recording"}
          title={
            !speech.supported
              ? "Voice input unavailable in this browser"
              : "Dictate a question"
          }
          onClick={() => speech.toggle(question)}
        >
          {speech.busy ? <Square /> : <Mic />}
        </button>
        <button
          type="submit"
          className="send"
          aria-label={busy ? "Asking..." : "Ask Buddy"}
          disabled={!question.trim() || speech.busy || busy}
        >
          <ArrowUp />
        </button>
      </form>
      {(speech.error || speech.busy) && (
        <p role="status" className="notice">
          {speech.error ||
            (speech.phase === "starting"
              ? "Waiting for microphone access…"
              : speech.phase === "stopping"
                ? "Finishing your transcript…"
                : "Listening… Press stop to review.")}
        </p>
      )}
    </div>
  );
  if (chatId && !chat && connected)
    return (
      <section className="empty-panel">
        <h1>Chat unavailable in this browser</h1>
        <Link to="/ask?mode=live">New chat</Link>
      </section>
    );
  if (!started)
    return (
      <Welcome scope={resourceTitle} suggest={fill}>
        {composer}
      </Welcome>
    );
  return (
    <section className="chat">
      {resourceTitle && (
        <Link className="scope" to="/library">
          <FileText />
          {resourceTitle}
        </Link>
      )}
      <div
        className="thread"
        role="log"
        aria-label="Conversation"
        aria-busy={busy}
        ref={thread}
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        <div className="reading">
          {messages.map((m, index) =>
            m.sender === "user" ? (
              <div key={index} className="user-question">
                {m.text}
              </div>
            ) : m.streaming && !m.text ? null : (
              <Answer
                key={m.id || index}
                answer={m}
                answerId={m.id || String(index)}
                regenerate={
                  !busy && !question && last === m
                    ? () => submit(m.question || "", m.previousQuestion)
                    : undefined
                }
              />
            ),
          )}
          {busy && (!last?.streaming || !last?.text) && (
            <div className="thinking" role="status">
              <Buddy mood="thinking" />
              Thinking<span>…</span>
            </div>
          )}
          {!busy && !last?.isError && !question && (
            <div className="followups">
              {followups.map((q) => (
                <button
                  key={q}
                  disabled={speech.busy}
                  onClick={() => submit(q)}
                >
                  <CornerDownRight />
                  {q}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {composer}
    </section>
  );
}
