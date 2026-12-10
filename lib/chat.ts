import { addMessage } from "./messages";
import { action } from "./backend";
import { addNotification } from "./notifications";
import { getCase } from "./store";

// A message between the citizen and the volunteer on a case. The other side gets a notification.
// A citizen message goes to the assigned volunteer; before there is one it goes to the accepting NGO,
// and before that to the admin.
export function sendMessageImpl(caseId: string, from: "citizen" | "volunteer", name: string, text: string): void {
  const body = text.trim();
  const c = getCase(caseId);
  if (!body || !c) return;
  addMessage({ caseId, from, name, text: body });

  if (from === "citizen") {
    if (c.rescuer) {
      addNotification({ audience: "volunteer", recipientId: c.rescuer.id, caseId, type: "citizen_message", title: "Message from the reporter", body });
    } else if (c.acceptedByOrgId) {
      addNotification({ audience: "ngo", recipientId: c.acceptedByOrgId, caseId, type: "citizen_message", title: "Message from the reporter", body });
    } else {
      addNotification({ audience: "admin", caseId, type: "citizen_message", title: "Message from the reporter", body });
    }
  } else {
    addNotification({ audience: "citizen", caseId, type: "volunteer_message", title: `Message from ${name}`, body });
  }
}

// Changes to shared data run on the server (see lib/backend.ts).
export const sendMessage = action("sendMessage", sendMessageImpl);
