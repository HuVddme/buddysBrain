import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen,
  Library,
  SquarePen,
  Settings2,
  Moon,
  Sun,
  Volume2,
  VolumeX,
  CircleHelp,
  Menu,
  PanelLeft,
  X,
  Trash2,
  Bookmark,
  Plus,
} from "lucide-react";
import { apiBaseUrl } from "../lib/liveService";
import { StudyProvider, useStudy } from "../lib/study";
import { chatUrl, saveDraft } from "../lib/chat";
import Buddy from "./Buddy";
import { PreferencesProvider, usePreferences } from "./preferences";

const newChat = "/ask?mode=live";
function Shell() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const main = useRef<HTMLElement>(null);
  const settings = useRef<HTMLDialogElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [deleting, setDeleting] = useState("");
  const { study, update, temporary } = useStudy();
  const { dark, sound, toggleDark, toggleSound } = usePreferences();
  const live = !!apiBaseUrl();
  const params = new URLSearchParams(search);
  const chatId = params.get("chat");
  const chat = study.chats.find((c) => c.id === chatId);
  const sample =
    pathname === "/ask" && (!live || params.get("mode") !== "live");
  const section =
    pathname === "/submit"
      ? "Add a resource"
      : pathname === "/library"
        ? "Library"
        : sample
          ? "Sample lessons"
          : chat?.title || "Buddy’s Brain";
  const page =
    pathname +
    (sample
      ? "demo"
      : chatId ||
        params.get("resource") ||
        (params.has("saved") ? "saved" : ""));
  const previous = useRef(page);
  useEffect(() => {
    document.title =
      section === "Buddy’s Brain" ? section : section + " · Buddy’s Brain";
    if (previous.current !== page) {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
      previous.current = page;
    }
  }, [page, section]);
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (
        (!e.ctrlKey && !e.metaKey) ||
        e.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;
      if (e.key.toLowerCase() === "k" && live) {
        e.preventDefault();
        navigate(newChat);
        requestAnimationFrame(() =>
          document.querySelector<HTMLTextAreaElement>("#question")?.focus(),
        );
      }
      if (e.key.toLowerCase() === "b") {
        e.preventDefault();
        if (window.matchMedia("(max-width: 760px)").matches) {
          setMobileOpen(true);
          drawer.current?.showModal();
        } else setCollapsed((c) => !c);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [navigate, live]);
  const links = [
    ...(live
      ? [
          {
            to: newChat,
            label: "New chat",
            Icon: SquarePen,
            active: !chatId && !sample && ["/", "/ask"].includes(pathname),
          },
        ]
      : []),
    {
      to: "/library",
      label: "Library",
      Icon: Library,
      active: pathname === "/library" && !params.has("saved"),
    },
    {
      to: "/library?saved=1",
      label: "Saved answers",
      Icon: Bookmark,
      active: pathname === "/library" && params.has("saved"),
    },
    { to: "/ask", label: "Sample lessons", Icon: BookOpen, active: sample },
    ...(live
      ? [
          {
            to: "/submit",
            label: "Add a resource",
            Icon: Plus,
            active: pathname === "/submit",
          },
        ]
      : []),
  ];
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeDrawer = () => {
    drawer.current?.close();
    setMobileOpen(false);
  };
  function navigation(mobile = false) {
    return (
      <div
        className="sidebar-inner"
        onClick={(e) => {
          if (mobile && (e.target as Element).closest("a")) closeDrawer();
        }}
      >
        <div className="brand-row">
          <Link to="/" className="brand" aria-label="Buddy’s Brain home">
            <Buddy />
            Buddy’s Brain
          </Link>
          <button
            className="icon-button"
            aria-label={mobile ? "Close menu" : "Collapse sidebar"}
            onClick={() => (mobile ? closeDrawer() : setCollapsed(true))}
          >
            {mobile ? <X /> : <PanelLeft />}
          </button>
        </div>
        <nav aria-label="Main navigation">
          {links.map(({ to, label, Icon, active }) => (
            <Link key={to} to={to} aria-current={active ? "page" : undefined}>
              <Icon />
              {label}
            </Link>
          ))}
        </nav>
        <div className="recent-list">
          {study.chats.length > 0 && <h2>Recent</h2>}
          {study.chats.map((c) => (
            <div key={c.id} className="recent-row">
              {deleting === c.id ? (
                <>
                  <button
                    className="danger"
                    onClick={() => {
                      saveDraft(c.id, "");
                      update((s) => ({
                        ...s,
                        chats: s.chats.filter((x) => x.id !== c.id),
                      }));
                      if (chatId === c.id) navigate(newChat, { replace: true });
                      setDeleting("");
                    }}
                  >
                    Delete chat
                  </button>
                  <button onClick={() => setDeleting("")}>Cancel</button>
                </>
              ) : (
                <>
                  <Link
                    title={c.title}
                    to={chatUrl(c.id)}
                    aria-current={chatId === c.id ? "page" : undefined}
                  >
                    {c.title}
                  </Link>
                  <button
                    className="icon-button delete"
                    aria-label={"Delete " + c.title}
                    onClick={() => setDeleting(c.id)}
                  >
                    <Trash2 />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
        <div className="sidebar-foot">
          <button
            onClick={() => {
              closeDrawer();
              settings.current?.showModal();
            }}
          >
            <Settings2 />
            Settings
          </button>
          <button
            className="icon-button"
            aria-label={dark ? "Use light mode" : "Use dark mode"}
            onClick={toggleDark}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </div>
    );
  }
  if (pathname === "/") {
    return (
      <div className="home-root">
        <div className="app-shell is-home">
          <a className="skip-link" href="#main-content">
            Skip to content
          </a>
          <header className="site-header">
            <Link to="/" className="brand" aria-label="Buddy’s Brain home">
              <Buddy />
              <span>Buddy’s Brain</span>
            </Link>
            <div className="header-tools">
              <Link
                className="icon-button"
                to="/?tour=1"
                aria-label="Replay quick tour"
                title="Quick tour"
              >
                <CircleHelp />
              </Link>
              <button
                className="icon-button"
                onClick={toggleDark}
                aria-label={dark ? "Use light mode" : "Use dark mode"}
                title={dark ? "Use light mode" : "Use dark mode"}
              >
                {dark ? <Sun /> : <Moon />}
              </button>
              <button
                className="icon-button"
                onClick={toggleSound}
                aria-pressed={sound}
                aria-label={
                  sound
                    ? "Turn completion sounds off"
                    : "Turn completion sounds on"
                }
                title={`Completion sounds ${sound ? "on" : "off"}`}
              >
                {sound ? <Volume2 /> : <VolumeX />}
              </button>
            </div>
          </header>
          <main
            id="main-content"
            ref={main}
            tabIndex={-1}
            className="workspace-main"
          >
            <div className="page-transition">
              <Outlet />
            </div>
          </main>
          <footer className="workspace-footer">
            <span>Made for curious minds.</span>
            <span>Buddy’s Brain</span>
          </footer>
        </div>
      </div>
    );
  }
  return (
    <div className="study-root">
      <div className={"app-shell" + (collapsed ? " collapsed" : "")}>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <aside className="desktop-sidebar" inert={collapsed || mobileOpen}>
          {navigation()}
        </aside>
        <dialog
          className="drawer"
          aria-label="Menu"
          ref={drawer}
          onClose={() => setMobileOpen(false)}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDrawer();
          }}
        >
          {mobileOpen && navigation(true)}
        </dialog>
        <div className="stage">
          <header className="compact-bar">
            <button
              className="icon-button mobile-menu"
              aria-label="Open menu"
              onClick={() => {
                setMobileOpen(true);
                drawer.current?.showModal();
              }}
            >
              <Menu />
            </button>
            <button
              className="icon-button expand"
              aria-label="Expand sidebar"
              onClick={() => setCollapsed(false)}
            >
              <PanelLeft />
            </button>
            <Link className="brand" to="/">
              <Buddy />
              Buddy’s Brain
            </Link>
            {live && (
              <Link to={newChat} className="icon-button" aria-label="New chat">
                <SquarePen />
              </Link>
            )}
          </header>
          {temporary && (
            <p role="status" className="notice">
              Storage is full or unavailable. New changes will only last until
              you reload.
            </p>
          )}
          <main ref={main} id="main-content" tabIndex={-1}>
            <Outlet />
          </main>
        </div>
        <dialog
          className="settings"
          aria-labelledby="settings-heading"
          ref={settings}
          onClick={(e) => {
            if (e.target === e.currentTarget) settings.current?.close();
          }}
        >
          <div>
            <div className="row">
              <h2 id="settings-heading">Settings</h2>
              <button
                className="icon-button"
                aria-label="Close settings"
                onClick={() => settings.current?.close()}
              >
                <X />
              </button>
            </div>
            <button onClick={toggleDark} aria-pressed={dark}>
              {dark ? <Sun /> : <Moon />} Dark mode{" "}
              <span>{dark ? "On" : "Off"}</span>
            </button>
            <button
              onClick={toggleSound}
              aria-label={
                sound
                  ? "Turn completion sounds off"
                  : "Turn completion sounds on"
              }
              aria-pressed={sound}
            >
              {sound ? <Volume2 /> : <VolumeX />} Completion sound{" "}
              <span>{sound ? "On" : "Off"}</span>
            </button>
            <Link to="/?tour=1" onClick={() => settings.current?.close()}>
              <CircleHelp />
              Quick tour
            </Link>
            <p>
              Chats, saved answers and collections stay in this browser.
              Uploaded resources are shared.
            </p>
            <p>New chat ⌘/Ctrl K · Sidebar ⌘/Ctrl B</p>
            {live && (
              <p>
                Read aloud by{" "}
                <a href="https://elevenlabs.io/" target="_blank" rel="noreferrer">
                  ElevenLabs
                </a>
              </p>
            )}
          </div>
        </dialog>
      </div>
    </div>
  );
}
export default function AppShell() {
  return (
    <PreferencesProvider>
      <StudyProvider>
        <Shell />
      </StudyProvider>
    </PreferencesProvider>
  );
}
