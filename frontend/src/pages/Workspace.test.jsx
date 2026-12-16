import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  MemoryRouter,
  Routes,
  Route,
  useNavigate,
  useLocation,
} from "react-router-dom";
import AppShell from "../components/AppShell";
import Home from "./Home";
import Library from "./Library";
import AskQuestion from "./AskQuestion";
import SubmitDocument from "./SubmitDocument";
import axios from "axios";

vi.mock("axios", () => ({ default: { post: vi.fn(), get: vi.fn() } }));
beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  vi.stubEnv("VITE_ENABLE_LIVE", "true");
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("SpeechRecognition", undefined);
  vi.stubGlobal("webkitSpeechRecognition", undefined);
  vi.stubGlobal("speechSynthesis", undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function HistoryControls() {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <>
      <button onClick={() => navigate(-1)}>Browser back</button>
      <button onClick={() => navigate(1)}>Browser forward</button>
      <output aria-label="Current URL">
        {location.pathname}
        {location.search}
      </output>
    </>
  );
}
function workspace(path = "/") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <HistoryControls />
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Home />} />
          <Route path="/ask" element={<AskQuestion />} />
          <Route path="/submit" element={<SubmitDocument />} />
          <Route path="/library" element={<Library />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

test("demo/live mode, URL and active navigation stay synchronized through browser history", async () => {
  const user = workspace("/ask?lesson=heaps");
  expect(screen.getByRole("heading", { name: "Binary heaps" })).toBeTruthy();
  await user.click(screen.getByRole("link", { name: "Ask live" }));
  expect(screen.getByLabelText("Current URL").textContent).toContain(
    "mode=live",
  );
  expect(
    within(screen.getByRole("navigation"))
      .getByRole("link", { name: "New chat" })
      .getAttribute("aria-current"),
  ).toBe("page");
  await user.click(screen.getByRole("button", { name: "Browser back" }));
  expect(screen.getByRole("heading", { name: "Binary heaps" })).toBeTruthy();
  expect(screen.queryByLabelText("Your question")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Browser forward" }));
  expect(screen.getByLabelText("Your question")).toBeTruthy();
  expect(axios.post).not.toHaveBeenCalled();
});

test("home demo action opens its lesson and shared navigation moves focus to the new page", async () => {
  const user = workspace();
  await user.click(screen.getByRole("link", { name: "Explore demo" }));
  expect(
    screen.getByRole("region", { name: "Sample lesson demo" }),
  ).toBeTruthy();
  expect(document.activeElement.id).toBe("main-content");
  await user.click(
    within(screen.getByRole("navigation")).getByRole("link", {
      name: "Add a resource",
    }),
  );
  expect(screen.getByRole("heading", { name: "Add a resource" })).toBeTruthy();
  expect(document.title).toBe("Add a resource · Buddy’s Brain");
});

test("suggested live questions fill a draft without sending an AI request", async () => {
  const user = workspace("/ask?mode=live");
  await user.click(
    screen.getByRole("button", { name: "What makes a function continuous?" }),
  );
  expect(screen.getByLabelText("Your question").value).toBe(
    "What makes a function continuous?",
  );
  expect(document.activeElement).toBe(screen.getByLabelText("Your question"));
  expect(axios.post).not.toHaveBeenCalled();
});

test("tour can be dismissed, stays dismissed and can be replayed", async () => {
  const user = workspace();
  expect(screen.queryByRole("dialog")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Settings" }));
  await user.click(screen.getByRole("link", { name: "Quick tour" }));
  expect(
    screen.getByRole("dialog", { name: "Meet Buddy: quick tour" }),
  ).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByRole("heading", { name: "Ask live" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Close tour" }));
  expect(screen.queryByRole("dialog")).toBeNull();

  await user.click(
    screen.getByRole("link", { name: "Explore demo", exact: true }),
  );
  await user.click(screen.getByRole("link", { name: "Buddy’s Brain home" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Settings" }));
  await user.click(screen.getByRole("link", { name: "Quick tour" }));
  expect(
    screen.getByRole("dialog", { name: "Meet Buddy: quick tour" }),
  ).toBeTruthy();
});

test("lesson progress survives navigation and resumes the same answer", async () => {
  const user = workspace("/ask?lesson=heaps");
  const questions = screen
    .getAllByRole("button")
    .filter((el) => el.closest(".suggested-questions"));
  await user.click(questions[0]);
  await user.click(questions[0]);
  expect(
    screen.getByRole("progressbar", { name: "Lesson progress" }).value,
  ).toBe(1);
  await user.click(questions[1]);
  expect(screen.getByRole("region", { name: "Lesson complete" })).toBeTruthy();
  await user.click(screen.getByRole("link", { name: "Buddy’s Brain home" }));
  await user.click(
    screen.getByRole("link", { name: /Continue where you left off/ }),
  );
  expect(
    screen.getByRole("progressbar", { name: "Lesson progress" }).value,
  ).toBe(2);
  expect(screen.getByRole("article").getAttribute("aria-label")).toBe(
    questions[1].textContent,
  );
  expect(axios.post).not.toHaveBeenCalled();
});

test("dark preference persists and completion sound is opt-in", async () => {
  const user = workspace();
  await user.click(screen.getByRole("button", { name: "Settings" }));
  expect(
    screen
      .getByRole("button", { name: "Turn completion sounds on" })
      .getAttribute("aria-pressed"),
  ).toBe("false");
  await user.click(screen.getByRole("button", { name: "Close settings" }));
  await user.click(screen.getByRole("button", { name: "Use dark mode" }));
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(localStorage.getItem("buddy:dark")).toBe("on");
  await user.click(screen.getByRole("button", { name: "Use light mode" }));
  expect(document.documentElement.dataset.theme).toBe("light");
});

test("form preview follows the draft without submitting it", async () => {
  const user = workspace("/submit");
  await user.type(screen.getByLabelText("Title"), "Heap practice");
  expect(
    within(screen.getByRole("region", { name: "Resource preview" })).getByRole(
      "heading",
      { name: "Heap practice" },
    ),
  ).toBeTruthy();
  expect(axios.post).not.toHaveBeenCalled();
});

test("home questions open a persistent conversation, with citations, follow-ups, and independent saved answers", async () => {
  const user = workspace();
  const item = {
    _id: "abc",
    title: "Juniper",
    media_type: "article",
    media_link: "https://example.com",
    passages: [{ citation: "P1", text: "Maple is first." }],
  };
  axios.post
    .mockResolvedValueOnce({
      data: { summary: "**Maple** [P1]", results: [item] },
    })
    .mockResolvedValueOnce({
      data: { summary: "Maple arrived first.", results: [item] },
    });
  await user.type(
    screen.getByLabelText("Your question"),
    "Who leaves first?{Enter}",
  );
  await user.click(await screen.findByRole("button", { name: "[P1]" }));
  expect(screen.getByRole("dialog").textContent).toContain("Maple is first.");
  await user.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.getByText("Maple").tagName).toBe("STRONG");
  await user.click(screen.getByRole("button", { name: "Save answer" }));
  await user.click(screen.getByRole("button", { name: "Explain simply" }));
  expect(axios.post.mock.calls[1][1]).toEqual({
    query: "Explain simply",
    previous_question: "Who leaves first?",
  });
  expect(await screen.findByText("Maple arrived first.")).toBeTruthy();
  const url = screen.getByLabelText("Current URL").textContent;
  expect(url).toContain("/ask?mode=live&chat=");
  cleanup();
  workspace(url);
  expect(await screen.findByText("Maple arrived first.")).toBeTruthy();
  await user.click(
    screen.getByRole("button", { name: "Delete Who leaves first?" }),
  );
  await user.click(screen.getByRole("button", { name: "Delete chat" }));
  await user.click(screen.getByRole("link", { name: "Saved answers" }));
  expect(await screen.findByRole("button", { name: "[P1]" })).toBeTruthy();
  expect(axios.post).toHaveBeenCalledTimes(2);
});

test("library collections are grouped by course and open a scoped chat", async () => {
  const item = {
    _id: "507f1f77bcf86cd799439011",
    title: "Juniper",
    course: "CS201",
    media_type: "document",
    media_link: "https://example.com",
  };
  axios.get.mockResolvedValue({ data: { items: [item], next_cursor: null } });
  const user = workspace("/library");
  await user.click(await screen.findByRole("button", { name: "Save Juniper" }));
  await user.click(screen.getByRole("button", { name: "My collections" }));
  expect(screen.getByRole("heading", { name: "CS201" })).toBeTruthy();
  await user.click(screen.getByRole("link", { name: /Juniper Ask/ }));
  axios.post.mockResolvedValue({
    data: { summary: "One queue", results: [item] },
  });
  await user.type(
    screen.getByLabelText("Your question"),
    "What is this about?{Enter}",
  );
  expect(axios.post.mock.calls[0][1]).toEqual({
    query: "What is this about?",
    resource_id: item._id,
  });
  expect(await screen.findByText("One queue")).toBeTruthy();
});

test("draft returns after visiting uploads and Shift Enter adds a newline", async () => {
  const user = workspace("/ask?mode=live");
  await user.type(
    screen.getByLabelText("Your question"),
    "One{Shift>}{Enter}{/Shift}Two",
  );
  await user.click(screen.getByRole("link", { name: "Add a resource" }));
  await user.click(
    within(screen.getByRole("navigation")).getByRole("link", {
      name: "New chat",
    }),
  );
  expect(screen.getByLabelText("Your question").value).toBe("One\nTwo");
  expect(axios.post).not.toHaveBeenCalled();
});

test("flashcards and written quizzes support self-grading without AI", async () => {
  const user = workspace("/ask?lesson=heaps");
  await user.click(screen.getByRole("button", { name: "Quiz" }));
  await user.type(screen.getByLabelText("Your answer"), "No");
  await user.click(screen.getByRole("button", { name: "Compare answers" }));
  expect(screen.getByRole("dialog").textContent).toContain(
    "minimum at the root",
  );
  await user.click(screen.getByRole("button", { name: "Got it" }));
  expect(screen.getByLabelText("Your answer").value).toBe("");
  await user.click(screen.getByRole("button", { name: "Close practice" }));
  await user.click(screen.getByRole("button", { name: "Flashcards" }));
  await user.click(screen.getByRole("button", { name: "Flip card" }));
  await user.click(screen.getByRole("button", { name: "Needs practice" }));
  expect(screen.getByRole("dialog").textContent).toContain("2 / 2");
  expect(axios.post).not.toHaveBeenCalled();
});

test("choosing a document supplies an editable title and prevents an empty upload", async () => {
  const user = workspace("/submit");
  await user.upload(
    screen.getByLabelText("Choose document"),
    new File([], "nothing.pdf"),
  );
  expect(screen.getByRole("alert").textContent).toContain("empty");
  await user.upload(
    screen.getByLabelText("Choose document"),
    new File(["notes"], "Graphs and trees.txt"),
  );
  expect(screen.getByLabelText("Title").value).toBe("Graphs and trees");
  await user.type(screen.getByLabelText("Title"), " I");
  expect(screen.getByLabelText("Title").value).toBe("Graphs and trees I");
  expect(axios.post).not.toHaveBeenCalled();
});
