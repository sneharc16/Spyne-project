// Domain model (PRD §13.1). All money in whole US dollars; all timestamps ISO-8601 strings
// so the store can persist to localStorage without revivers.

export type ISODate = string;

export interface AddOn {
  name: string;
  price: number;
}

export interface Rooftop {
  id: string;
  groupId: string; // opt-outs suppress across every rooftop of the group (L3)
  name: string;
  city: string;
  state: string;
  timezone: string; // IANA
  docFeeMax: number;
  mandatoryAddOns: AddOn[];
  floorplanAPR: number; // e.g. 0.085
  lat?: number; // for transfer distance (Build 1)
  lng?: number;
}

export type BodyType = "sedan" | "suv" | "truck" | "coupe" | "hatchback" | "minivan";
export type UnitStatus = "available" | "pending" | "sold" | "in_transit";

export interface PriceLadderStep {
  day: number; // days-in-stock at which the dealer's fixed ladder cuts
  cut: number; // dollars
  /** When a cut was actually taken (for price history / L14). Seeded cuts default to acquiredAt + day. */
  at?: ISODate;
}

export interface VinFacts {
  owners: number;
  serviceRecords: number;
  lastServiceAt: ISODate;
  accidents: number;
  features: string[];
}

export interface Media {
  vin: string; // L11: media must belong to this VIN
  url: string;
  kind: "studio_preview" | "photo";
  label?: string;
}

/** Conditional incentives exist in the feed but are never subtracted from an advertised price (L6). */
export interface Rebate {
  name: string;
  amount: number;
  conditional: true;
}

export interface Unit {
  vin: string;
  rooftopId: string;
  year: number;
  make: string;
  model: string;
  trim: string;
  body: BodyType;
  miles: number;
  color: string;
  colorHex: string;
  listPrice: number;
  unitCost: number;
  reconCost: number;
  acquiredAt: ISODate;
  status: UnitStatus;
  statusChangedAt: ISODate;
  priceLadder: PriceLadderStep[];
  cutsTaken: PriceLadderStep[]; // ladder steps already applied to listPrice
  wholesaleEstimate: number;
  rebates: Rebate[];
  vinFacts: VinFacts;
  media: Media[];
  /** Set while a store-to-store transfer is on the road. */
  transferEta?: ISODate;
  transferFrom?: string;
  /** Studio metadata (Build 2). */
  mediaQuality?: MediaQuality;
  vdpViews7d?: number;
  reshootRequestedAt?: ISODate;
}

export interface MediaQuality {
  photoCount: number;
  hasInterior: boolean;
  has360: boolean;
  consistentBackground: boolean;
  shotAt: ISODate;
}

export type ConsentType = "marketing_written" | "service_only" | "none";

export interface Consent {
  type: ConsentType;
  source: string;
  timestamp: ISODate | null;
  disclosureText: string;
}

export interface Suppression {
  status: "active" | "opted_out";
  at?: ISODate;
  keyword?: string;
  /** Narrower than an opt-out: contact said they bought elsewhere / wrong person (§12.5). */
  salesSuppressed?: boolean;
}

export interface Interest {
  bodies: BodyType[];
  makes: string[];
  models: string[];
  budgetMin: number;
  budgetMax: number;
  yearMin: number;
  maxMiles: number;
  leaseEndsAt?: ISODate;
  lastInquiryAt: ISODate;
  lastVehicleViewed: string; // e.g. "2021 RAV4"
}

export interface Contact {
  id: string;
  rooftopId: string;
  firstName: string;
  lastNameInitial: string;
  phoneMasked: string;
  emailMasked: string;
  emailUnsubscribed: boolean;
  timezone: string;
  interest: Interest;
  consent: Consent;
  suppression: Suppression;
  lastMarketingAt?: ISODate;
  lastFeaturedVin?: string;
  /** The car they own, from DMS service history (Build 2, service-lane acquisition). */
  ownedVehicle?: OwnedVehicle;
}

export interface OwnedVehicle {
  year: number;
  make: string;
  model: string;
  body: BodyType;
  miles: number;
  nextServiceAt?: ISODate;
}

// ---------- Matching ----------

export type ReasonCode =
  | "BODY_MATCH"
  | "MAKE_MODEL_MATCH"
  | "BUDGET_FIT"
  | "BUDGET_NEAR"
  | "YEAR_FIT"
  | "MILES_FIT"
  | "LEASE_ENDING"
  | "RECENT_INQUIRY";

export interface ChannelEligibility {
  sms: boolean;
  email: boolean;
  /** Short human reason when a channel is unavailable. */
  reason?: string;
}

export interface MatchCandidate {
  vin: string;
  score: number;
  reasons: ReasonCode[];
}

export interface Match extends MatchCandidate {
  contactId: string;
  rooftopId: string;
  holdout: boolean;
  eligibility: ChannelEligibility;
  /** Next-best eligible units for this contact (used for the sold-mid-chat pivot). */
  alternates: MatchCandidate[];
}

export type EngagementState = "contacted" | "engaged" | "appointment" | "showed";

export interface Engagement {
  contactId: string;
  vin: string;
  state: EngagementState;
  at: ISODate;
}

// ---------- Decisions ----------

export type DecisionAction = "hold" | "cut" | "wholesale" | "transfer" | "watch";

/** Moving a unit to another store in the group whose buyers fit it (Build 1). */
export interface TransferOption {
  rooftopId: string;
  label: string; // "Fort Worth"
  buyers: number; // buyers at that store this car would be the best option for
  roadMiles: number;
  cost: number;
  transitDays: number;
  ev: number;
}

export interface DecisionMath {
  daysInStock: number;
  dailyInterest: number;
  interestToDate: number;
  monthlyDepRate: number;
  dailyDep: number;
  carryPerDay: number; // dailyInterest + dailyDep
  frontGross: number;
  matched: number;
  engaged: number;
  pSale14: number;
  pSaleAfterCut: number;
  horizonDays: number; // N used for EV comparison (14)
  nextCut: number;
  nextCutDay: number | null;
  nextCutInDays: number | null;
  wholesaleEstimate: number;
  evHold: number;
  evCut: number;
  evWholesale: number;
  /** Every evaluated destination, best first, and the best EV (null when none qualifies). */
  transferOptions: TransferOption[];
  evTransfer: number | null;
}

export interface Decision {
  vin: string;
  action: DecisionAction;
  holdDays?: number;
  cutAmount?: number;
  transfer?: TransferOption;
  reasonLine: string;
  guardrails: string[]; // which guardrail (if any) overrode the max-EV choice
  math: DecisionMath;
  risk: number;
}

export interface Assumptions {
  monthlyDepRate: number;
  baseSaleProb: number;
  engagedLift: number;
  matchedLift: number;
  cutLift: number;
  pSaleCap: number;
  pSaleAfterCutCap: number;
  horizonDays: number;
}

// ---------- Messaging + Guard ----------

export type Channel = "sms" | "email";
export type Direction = "outbound" | "inbound" | "system";

export interface Message {
  id: string;
  direction: Direction;
  channel: Channel;
  text: string;
  createdAt: ISODate;
  guardCheckId?: string;
  /** Set when the Guard queued the message for the next allowed send window (L4). */
  scheduledFor?: ISODate;
  /** For system bubbles: block / queue / info. */
  tone?: "block" | "queue" | "info";
}

export interface Thread {
  id: string;
  contactId: string;
  rooftopId: string;
  vin: string; // the car currently featured in this thread
  channel: Channel;
  messages: Message[];
  /** (contact, VIN) pairs that already received their first written message with a total price (L7). */
  pricedVins: string[];
}

export type RuleId =
  | "L1" | "L2" | "L3" | "L4" | "L5" | "L6" | "L7" | "L8" | "L9" | "L10" | "L11" | "L12" | "L13" | "L14"
  | "NUM"; // free-number scan in LLM-written spans

export interface GuardCheck {
  rule: RuleId;
  pass: boolean;
  detail: string;
}

export type GuardAction = "send" | "block" | "queue" | "rewrite";

export interface AuditEntry {
  id: string;
  at: ISODate;
  contactId: string;
  contactMasked: string;
  rooftopId: string;
  vin: string;
  channel: Channel;
  result: "sent" | "blocked" | "queued" | "rewritten";
  failedRules: RuleId[];
  checks: GuardCheck[];
  priceShown: number | null;
  priceSource: string | null;
  finalText: string | null;
  scheduledFor?: ISODate;
  retainUntil: ISODate;
}

export type TaskKind = "follow_up" | "fni_handoff" | "trade_in" | "outreach" | "acquisition";

export interface CrmTask {
  id: string;
  leadId: string; // = contactId
  kind: TaskKind;
  title: string;
  note: string;
  vin?: string;
  createdAt: ISODate;
  dueAt: ISODate;
  assignee: string;
  done: boolean;
  source: "baton";
}

export interface SeedData {
  anchor: ISODate; // the "now" the seed was generated against; rebased at hydration
  rooftops: Rooftop[];
  units: Unit[];
  contacts: Contact[];
  engagements: Engagement[];
  threads: Thread[];
  audit: AuditEntry[]; // Guard log for the pre-baked threads' messages
}
