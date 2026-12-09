import "server-only";
import type { Case, Offer, Org, VolunteerRec } from "@/lib/types";

// Database rows <-> the app's domain types. Rows use snake_case, the app uses camelCase.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const num = (v: unknown): number | undefined => (v === null || v === undefined ? undefined : Number(v));
const str = (v: unknown): string | undefined => (v === null || v === undefined ? undefined : String(v));
const nul = <T>(v: T | undefined): T | null => (v === undefined ? null : v);

export function offerFromRow(r: Row): Offer {
  return {
    id: r.id,
    orgId: r.org_id,
    offeredAt: new Date(r.sent_at).toISOString(),
    expiresAt: new Date(r.expires_at).toISOString(),
    state: r.status,
    radiusKm: Number(r.radius_km ?? 0),
    distanceKm: num(r.distance_km),
    reason: str(r.decline_reason),
    decidedAt: r.decided_at ? new Date(r.decided_at).toISOString() : undefined,
    manual: r.manual || undefined,
    passedFrom: str(r.passed_from),
    rank: num(r.rank),
    score: num(r.score),
    why: str(r.why),
    seenAt: r.seen_at ? new Date(r.seen_at).toISOString() : undefined,
    wave: num(r.wave),
  };
}

export function offerToRow(o: Offer): Row {
  return {
    id: o.id,
    org_id: o.orgId,
    rank: nul(o.rank),
    status: o.state,
    sent_at: o.offeredAt,
    expires_at: o.expiresAt,
    decline_reason: nul(o.reason),
    radius_km: o.radiusKm,
    distance_km: nul(o.distanceKm),
    decided_at: nul(o.decidedAt),
    manual: Boolean(o.manual),
    passed_from: nul(o.passedFrom),
    score: nul(o.score),
    why: nul(o.why),
    seen_at: nul(o.seenAt),
    wave: nul(o.wave),
  };
}

// `rescuer` is filled by the caller from the volunteer row.
export function caseFromRow(r: Row, offers: Offer[], rescuer?: Case["rescuer"], reportIds: string[] = []): Case {
  return {
    id: r.id,
    animalId: r.animal_id,
    reportIds,
    species: r.species,
    label: r.label,
    urgency: r.urgency,
    confidence: Number(r.confidence ?? 0),
    parameters: Array.isArray(r.parameters) ? r.parameters : [],
    summary: r.summary ?? "",
    firstAidScriptId: r.first_aid_script_id ?? "",
    serviceType: r.service_type,
    landmark: r.landmark ?? "",
    lat: num(r.lat),
    lng: num(r.lng),
    photoThumb: r.thumb_path ?? undefined,
    verification: r.verification ?? undefined,
    possibleDuplicateOf: r.possible_duplicate_of ?? undefined,
    needsHumanConfirm: Boolean(r.needs_human_confirm),
    aiUnavailable: r.ai_unavailable || undefined,
    ai: r.ai ?? undefined,
    status: r.status,
    offers,
    offerRadiusKm: num(r.offer_radius_km),
    dispatch: r.dispatch ?? undefined,
    acceptedByOrgId: str(r.accepted_by_org_id),
    rescuer,
    volunteerResponse: r.volunteer_response ?? undefined,
    startLat: num(r.start_lat),
    startLng: num(r.start_lng),
    acceptedAt: r.accepted_at ? new Date(r.accepted_at).toISOString() : undefined,
    etaSeconds: num(r.eta_seconds),
    etaMinutes: num(r.eta_minutes),
    outcome: r.outcome ?? undefined,
    createdAt: new Date(r.reported_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
    trackingToken: str(r.tracking_token),
    version: num(r.version),
  };
}

// The columns the engine may change on a case. Used to diff before/after and to build the commit patch.
export function caseToRow(c: Case): Row {
  return {
    species: c.species,
    label: c.label,
    urgency: c.urgency,
    confidence: c.confidence,
    parameters: c.parameters,
    summary: c.summary,
    first_aid_script_id: c.firstAidScriptId,
    service_type: c.serviceType,
    landmark: c.landmark,
    lat: nul(c.lat),
    lng: nul(c.lng),
    verification: nul(c.verification),
    possible_duplicate_of: nul(c.possibleDuplicateOf),
    needs_human_confirm: c.needsHumanConfirm,
    ai_unavailable: Boolean(c.aiUnavailable),
    ai: nul(c.ai),
    status: c.status,
    offer_radius_km: nul(c.offerRadiusKm),
    dispatch: nul(c.dispatch),
    accepted_by_org_id: nul(c.acceptedByOrgId),
    rescuer_id: nul(c.rescuer?.id),
    volunteer_response: nul(c.volunteerResponse),
    start_lat: nul(c.startLat),
    start_lng: nul(c.startLng),
    accepted_at: nul(c.acceptedAt),
    eta_seconds: nul(c.etaSeconds),
    eta_minutes: nul(c.etaMinutes),
    outcome: nul(c.outcome),
  };
}

export function orgFromRow(r: Row): Org {
  return {
    id: r.id,
    name: r.name,
    type: r.type,
    registrationNumber: r.registration_number ?? "",
    contactPerson: r.contact_person ?? "",
    phone: r.phone ?? "",
    email: r.email ?? "",
    address: r.address ?? "",
    serviceArea: r.service_area ?? "",
    lat: Number(r.lat),
    lng: Number(r.lng),
    species: r.species ?? [],
    kennels: { total: Number(r.capacity ?? 0), used: Number(r.kennels_used ?? 0) },
    open24x7: Boolean(r.open_24x7),
    emergency: r.emergency || undefined,
    listingId: str(r.listing_id),
    demoAccess: r.is_demo || undefined,
    onDuty: r.on_duty,
    rating: Number(r.rating_count) > 0 ? { count: Number(r.rating_count), mean: Number(r.rating_mean) } : undefined,
    test: r.is_test || undefined,
    verified: Boolean(r.verified),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date(0).toISOString(),
  };
}

export function volunteerFromRow(r: Row): VolunteerRec {
  return {
    id: r.id,
    orgId: r.org_id,
    name: r.name,
    phone: r.phone,
    area: r.area ?? "",
    lat: Number(r.lat),
    lng: Number(r.lng),
    skills: r.skills ?? [],
    animals: r.animals ?? [],
    vehicle: r.vehicle,
    days: r.days ?? [],
    from: r.from_time,
    to: r.to_time,
    languages: r.languages ?? [],
    onShift: Boolean(r.on_shift),
    approval: r.status === "approved" ? "approved" : "pending",
    reliability: Number(r.reliability ?? 0.7),
    createdAt: new Date(r.created_at).toISOString(),
  };
}
