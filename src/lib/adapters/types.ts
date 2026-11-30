import type { CrmTask, Media, ReasonCode, VinFacts } from "../types";

// Integration seams with Spyne products (PRD §12.6). Mocks now; real adapters later.

export interface CrmAdapter {
  createTask(t: CrmTask): Promise<void>;
  writeNote(leadId: string, note: string): Promise<void>;
}

export interface ViniBrief {
  contactId: string;
  vin: string;
  reasons: ReasonCode[];
  vinFacts: VinFacts;
  mediaUrls: string[];
  priceToken: string;
  guardCheckId: string;
}

export interface ViniAdapter {
  sendBrief(b: ViniBrief): Promise<{ threadId: string }>;
}

/** Mirrors Spyne Studio API concepts: media is keyed by VIN / dealerVinId. */
export interface StudioAdapter {
  getMedia(vin: string): Promise<Media[]>;
}

export interface OutboundMessage {
  contactId: string;
  channel: "sms" | "email";
  text: string;
  guardCheckId: string;
  scheduledFor?: string;
}

/** Twilio (or Spyne's own messaging) later; mock now. */
export interface MessagingAdapter {
  send(m: OutboundMessage): Promise<void>;
}
