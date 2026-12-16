import type { Conversation } from "./study";
export function chatUrl(id: string) {
  return "/ask?mode=live&chat=" + encodeURIComponent(id);
}
export function documentUrl(id?: string, title?: string) {
  const params = new URLSearchParams({ mode: "live" });
  if (id) {
    params.set("resource", id);
    if (title) params.set("title", title);
  }
  return "/ask?" + params;
}
export function rememberChat(chat: Conversation, history: Conversation[]) {
  // Keep bounded snapshots of recent turns, including each answer’s own evidence.
  const recent = [
    { ...chat, messages: chat.messages.slice(-40) },
    ...history.filter((item) => item.id !== chat.id),
  ];
  return recent.slice(0, 25);
}
export function readDraft(key: string) {
  try {
    return sessionStorage.getItem("buddy:draft:" + key) || "";
  } catch {
    return "";
  }
}
export function saveDraft(key: string, value: string) {
  try {
    if (value) sessionStorage.setItem("buddy:draft:" + key, value);
    else sessionStorage.removeItem("buddy:draft:" + key);
  } catch {
    /* The current tab can still use the editor. */
  }
}
