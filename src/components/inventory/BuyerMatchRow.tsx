"use client";
import { Ban, Mail, MessageSquare } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { Badge } from "@/components/ui/badge";
import type { Contact, EngagementState, Match, ReasonCode } from "@/lib/types";
import { channelEligibility, REASON_LABELS } from "@/lib/matchEngine";
import { contactLabel } from "@/lib/format";
import { daysBetween } from "@/lib/time";

export function reasonChip(code: ReasonCode, contact: Contact, now: Date): string {
  if (code === "LEASE_ENDING" && contact.interest.leaseEndsAt) {
    const d = daysBetween(now, contact.interest.leaseEndsAt);
    const months = Math.round(d / 30);
    return months <= 0 ? "Lease ends this month" : `Lease ends in ${months} month${months === 1 ? "" : "s"}`;
  }
  return REASON_LABELS[code];
}

// Avatar colours: Spyne-adjacent hues, all with white text above 4.5:1.
const AVATAR = ["#4600f2", "#6e1db9", "#2440c8", "#067647", "#b42318", "#b54708", "#0e7490", "#7c3aed"];

const ENGAGEMENT: Record<EngagementState, { label: string; tone: "brand" | "info" | "success" | "neutral" }> = {
  contacted: { label: "Contacted", tone: "neutral" },
  engaged: { label: "Engaged", tone: "info" },
  appointment: { label: "Appointment set", tone: "brand" },
  showed: { label: "Showed", tone: "success" },
};

// BuyerMatchRow (PRD §11.3): masked name, last interest, reason chips, channel eligibility, engagement.
export function BuyerMatchRow({ match, contact, engagement, suppressed, now }: {
  match: Match; contact: Contact; engagement?: EngagementState; suppressed: boolean; now: Date;
}) {
  const elig = suppressed ? { sms: false, email: false, reason: "Opted out" } : channelEligibility(contact);
  const viewedMonth = formatInTimeZone(new Date(contact.interest.lastInquiryAt), contact.timezone, "MMM");
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-pill text-[14px] font-semibold text-white"
            style={{ background: AVATAR[contact.id.split("").reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % AVATAR.length] }} aria-hidden="true">
            {contact.firstName[0]}{contact.lastNameInitial}
          </span>
          <div className="min-w-0">
          <p className="text-[15px] font-medium text-ink">{contactLabel(contact)} <span className="text-[12px] font-normal text-muted">{contact.phoneMasked}</span></p>
          <p className="text-[13px] text-muted">Looked at {contact.interest.lastVehicleViewed} · {viewedMonth}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {elig.sms ? (
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#067647]"><MessageSquare size={14} aria-hidden="true" /> SMS ✓</span>
          ) : elig.email ? (
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-info"><Mail size={14} aria-hidden="true" /> Email only</span>
          ) : (
            <span className="inline-flex items-center gap-1 text-right text-[12px] font-medium text-[#b42318]"><Ban size={14} aria-hidden="true" /> Blocked: {elig.reason?.toLowerCase()}</span>
          )}
          {engagement ? <Badge tone={ENGAGEMENT[engagement].tone}>{ENGAGEMENT[engagement].label}</Badge> : <span className="text-[12px] text-muted">Not contacted</span>}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {match.reasons.map((r) => <Badge key={r} tone="neutral">{reasonChip(r, contact, now)}</Badge>)}
        <Badge tone="brand" className="tabular-nums">Score {match.score}</Badge>
      </div>
    </li>
  );
}
