import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import type { ChatMessage, Resource } from "./types";

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  resourceId?: string;
  resourceTitle?: string;
}
export type SavedAnswer = ChatMessage & { id: string; question: string };
type Study = {
  chats: Conversation[];
  answers: SavedAnswer[];
  collection: Resource[];
};
const storageKey = "buddy:study:v1";
const empty: Study = { chats: [], answers: [], collection: [] };
function load(): Study {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (
      data &&
      [data.chats, data.answers, data.collection].every(Array.isArray)
    )
      return data;
  } catch {
    /* Browser storage is optional. */
  }
  return empty;
}
const Workspace = createContext<{
  study: Study;
  update: (fn: (prev: Study) => Study) => void;
  temporary: boolean;
} | null>(null);

export function StudyProvider({ children }: { children: ReactNode }) {
  const [study, update] = useState(load);
  const [temporary, setTemporary] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(study));
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
  }, [study]);
  return (
    <Workspace.Provider value={{ study, update, temporary }}>
      {children}
    </Workspace.Provider>
  );
}
// eslint-disable-next-line react-refresh/only-export-components
export function useStudy() {
  const workspace = useContext(Workspace);
  return {
    ...(workspace ?? { study: empty, update: () => {}, temporary: false }),
    connected: !!workspace,
  };
}
