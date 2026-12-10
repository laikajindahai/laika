import { useMemo } from "./reactHooks";
import { createListStore } from "./localList";

// A short message thread per case between the citizen and the volunteer on the case.

export interface Message {
  id: string;
  caseId: string;
  from: "citizen" | "volunteer";
  name: string;
  text: string;
  createdAt: string; // ISO
}

const store = createListStore<Message>("messages");
let counter = 0;

export function addMessage(m: Omit<Message, "id" | "createdAt">): Message {
  const created: Message = {
    ...m,
    id: `m-${Date.now().toString(36)}-${(counter++).toString(36)}`,
    createdAt: new Date().toISOString(),
  };
  store.write([...store.read(), created]);
  return created;
}

export function replaceMessages(list: Message[]): void {
  store.write(list);
}

export function useMessages(caseId: string | undefined): Message[] {
  const all = store.useList();
  return useMemo(
    () => (caseId ? all.filter((m) => m.caseId === caseId).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : []),
    [all, caseId],
  );
}
