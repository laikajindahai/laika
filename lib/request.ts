import { getContact, getOrg, SERVICE_LABEL } from "./contacts";
import { getScript } from "./firstAid";
import type { Case, Report } from "./types";

// Drafts the outgoing request to the matched service. Facts only, no diagnosis.
// The reporter's contact is included only when the reporter chose to share it.
export function draftRequest(c: Case, report?: Report): string {
  const contact = getContact(c.assignedContactId);
  const org = contact ? getOrg(contact.orgId) : undefined;
  const script = getScript(c.firstAidScriptId);
  const gps = c.lat !== undefined && c.lng !== undefined ? ` (${c.lat.toFixed(5)}, ${c.lng.toFixed(5)})` : "";

  return [
    `PawAlert rescue request${org ? ` to ${org.name} (${SERVICE_LABEL[c.serviceType]})` : ""}`,
    "",
    `Animal: ${c.label}`,
    `Urgency: ${c.urgency}`,
    `Location: ${c.landmark}${gps}`,
    `Summary: ${c.summary}`,
    `First aid given to reporter: ${script.title}. ${script.steps.join(" ")}`,
    `Reporter contact: ${report?.reporterContact ? report.reporterContact : "Not shared (reporter is anonymous)"}`,
    "",
    "Please reply with whether you can attend and your ETA.",
  ].join("\n");
}
