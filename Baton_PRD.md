# Baton: PRD and Build Spec
**A car-first, compliance-safe agentic layer for Spyne Dealer OS**
Owner: Sneha Roychowdhury · Assignment: Spyne Product Builder Intern · Build window: 3.5 days · Deploy: Vercel

> **How to use this file (for Claude Code):** read the whole document before writing code. Build in the order given in Section 14. Commit after every phase. Where this spec conflicts with your own instinct, follow the spec and leave a `// NOTE:` explaining the alternative. Never invent a feature that is not here.

---

## 0. Step zero: match Spyne's visual language

Spyne's design must be extracted from the live site before building any UI.

1. Run this once with Playwright to dump the real tokens:
   ```bash
   npm i -D playwright && npx playwright install chromium
   node scripts/extract-spyne-style.mjs
   ```
   `scripts/extract-spyne-style.mjs` must:
   - Open `https://www.spyne.ai/` and `https://www.spyne.ai/conversational-ai` at 1440px and 390px widths.
   - Record computed `font-family`, `font-size`, `font-weight`, `color`, `background` for: `body`, `h1`, `h2`, `p`, the primary CTA button ("Book a Demo" / "Get Started"), a card, the nav bar, a badge/pill, the footer.
   - Dump every CSS custom property on `:root`.
   - Save full-page screenshots to `docs/reference/` (for my own reference only; never ship them).
   - Write results to `docs/spyne-tokens.json`.
2. Map the extracted values into `src/styles/tokens.css`. If extraction fails, use the fallback tokens in Section 9.
3. Copy Spyne's **design language** (spacing, radius, type scale, card style, button shape, colour roles, section rhythm). Do **not** copy Spyne's logo, illustrations, photos or copy text. The product wordmark is "Baton" with a small caption "a concept for Spyne Dealer OS".

---

## 1. One-line pitch

> Pricing tools see market demand. Only your CRM sees your own buyers. **Baton tells the used-car manager, for every aging car, whether a real buyer already exists before he cuts the price, and hands that buyer to Vini with a compliance-safe message.**

## 2. Problem

- US dealers lose money on every day a used car sits unsold: floorplan interest, depreciation and eventually forced price cuts or wholesale losses.
- At the same time, thousands of past leads sit unengaged in the CRM. Spyne's own position: dealers have an engagement problem, not a lead problem.
- Today these two leaks are handled by different people in different tools. The used-car manager walks an aging spreadsheet every Monday and cuts prices by a fixed ladder. The BDC works leads lead-first, with no view of which car needs a buyer this week.
- Automated outreach is now legally risky. FTC pricing guidance (Sept 2026), California's CARS Act (Oct 2026) and the FCC's TCPA revoke-all rule (Nov 25, 2026) punish stale prices, payment quotes without full disclosure, and texts without consent.

## 3. Insight and positioning

- **Car-first, not lead-first.** Spyne already runs lead-first reactivation through Vini. Baton starts from the car: "who should buy *this* car before day 60?"
- **Baton is a Vini add-on, not a new product.** Vini owns conversations. Baton decides *which car, which buyer, whether it is safe to send*, and hands Vini a brief.
- **Every feature deletes a task** (Spyne's own rule). Baton replaces the Monday aged-inventory review and the BDC's manual call-list building. It adds no new daily ritual.

## 4. Users and their moment

| Role | Moment today | Baton replaces it with |
|---|---|---|
| Used-car manager | Monday spreadsheet walk; cuts prices on a fixed ladder | **Aged-Unit Review**: one recommendation per VIN (hold / cut / wholesale) with the math shown |
| BDC rep | Builds own call list by digging through CRM | **Baton side panel inside the CRM**: matched car + reason + safe draft; "Accept" writes a task into the CRM's own task list |
| GM | Asks for reports nobody trusts | **Weekly Receipt email**: leading indicators per rooftop, sold-unit lift only at network level with confidence intervals |
| Compliance / dealer counsel | No visibility into automated messages | **Compliance log**: every send attempt, every check, price source, retention date |

## 5. Goals and non-goals

**Goals (prototype)**
1. Show a working car-first match engine on realistic seed data.
2. Show a decision engine that recommends hold / cut / wholesale with transparent math.
3. Show a Compliance Guard that provably blocks unsafe messages (two live demo moments).
4. Show integration seams with Spyne products (Vini, Studio AI, CRM adapters) as typed interfaces with mocks.
5. Show honest unit economics in-app.
6. Mobile-first UI in Spyne's visual language. Lighthouse mobile performance ≥ 90.

**Non-goals (explicitly cut, with reasons, after internal debate)**
- No voice or inbound handling: Vini already does it.
- No separate chat agent or handoff card: Vini owns conversations and escalation.
- No live CRM/DMS/SMS integrations: adapters with mocks only.
- No AI-written prices, payments, or rankings: deterministic code only.
- No credit, equity or payment-fit matching: no credit data, and fair-lending risk.
- No texting service-only customers about sales: their consent covers service only.
- No GM dashboard: a weekly email replaces it.
- No database or auth: seeded data + client state for the prototype.

## 6. Success metrics

**Product metrics shown in-app (simulated data, clearly labelled):**
- Aging units with a decision taken within 24h.
- Price cuts avoided ($) = cuts the ladder would have made minus cuts approved.
- Matched → engaged → appointment → show rate.
- Guard block rate by reason.

**Business metrics Spyne would track:** Vini add-on attach rate, Vini logo churn for attached vs not attached rooftops, network-level incremental sales from the pooled holdout.

## 7. Unit economics (render this on `/economics`)

Defaults below are the **conservative case** agreed in the internal debate. All inputs editable.

| Input | Default | Pessimistic |
|---|---|---|
| Consented dormant contacts reachable / month | 1,500 | 1,500 |
| Attributed conversion per contact / month | 0.06% | 0.03% |
| Share of attributed sales that are incremental | 60% | 40% |
| Gross per incremental sale (front + F&I) | $1,700 | $1,200 |
| Aging units / month | 15 | 15 |
| Price cuts avoided / month | 4 × $500 | 1 × $500 |
| Cash floorplan interest saved / month | $200 | $100 |
| Baton price to dealer (Vini add-on) | $399 / rooftop / month | $399 |
| Spyne COGS (messaging + LLM + infra + 10DLC) | ~$200 / rooftop / month | ~$220 |

Formulas:
- `incrementalSales = contacts × conv × incrementalShare`
- `dealerValue = incrementalSales × gross + cutsAvoided × cutSize + interestSaved`
- `dealerROI = dealerValue / price`
- `spyneMargin = (price − cogs) / price`

Show: dealer value (~$3,100 default, ~$700 pessimistic), dealer ROI, Spyne gross margin (~50%). Add one line: *"Spyne's bigger payoff is lower Vini churn; standalone Baton would not be margin-viable."* Do not show any number above these defaults as a headline.

## 8. Legal and compliance requirements (the Guard enforces these in code)

> Footer on every page: "Prototype. Built for TCPA, FTC Section 5 and California CARS Act compliance by design. Final sign-off belongs to the dealer's counsel."

| # | Rule | Source | Enforcement |
|---|---|---|---|
| L1 | Marketing texts need prior express written consent | TCPA | `consent.type === "marketing_written"` with `source`, `timestamp`, `disclosureText` required for SMS/MMS. Otherwise email only (if not unsubscribed) or skip |
| L2 | Service-only consent cannot receive sales messages | TCPA | Block sales outreach to `service_only` contacts |
| L3 | Opt-out keywords: stop, quit, end, revoke, opt out, cancel, unsubscribe (case-insensitive, whole message or start) | FCC order, effective Nov 25 2026 | Instant global suppression across all rooftops of the group for all marketing. Send one confirmation message only |
| L4 | Quiet hours | TCPA + state mini-TCPAs | Send only 09:00 to 20:00 in the contact's local timezone, Mon to Sat, not on US federal holidays |
| L5 | Frequency | State mini-TCPAs; own policy | Max 1 marketing outreach and 1 featured car per person per 14 days |
| L6 | Advertised/quoted price = full price any buyer can pay, excluding only government charges | FTC FAQ Sept 2026; CA CARS Act | `totalPrice = listPrice + maxDocFee + mandatoryDealerAddOns`. Never subtract conditional rebates. Always followed by "plus tax, title and registration" |
| L7 | First written message about a specific vehicle must include the total price, and must be kept 2 years | CA CARS Act | Guard auto-inserts the price token in the first message per (contact, VIN). Log `retainUntil = sentAt + 2 years` |
| L8 | No misrepresenting availability | CA CARS Act; FTC Act | Live VIN status checked at send time. Sold / pending / in-transit blocks or rewrites the message |
| L9 | No monthly-payment quotes from automation | CA CARS Act; TILA/Reg Z triggering terms | Block `$/mo`, `per month`, `monthly`, `APR`, `down payment`, `financing at`, `approved`, `guaranteed`. Route to human F&I handoff |
| L10 | Disclose the bot | Maine, New Jersey, Utah bot laws | First message in every thread starts with "This is {Dealer}'s automated assistant." |
| L11 | Honest media | FTC Act; CA CARS Act | Studio AI media must be of the same VIN. In-transit units show a "Placeholder image" label |
| L12 | Fair matching | ECOA / fair lending caution | Match only on stated preferences (make, model, body, budget band, timing, mileage tolerance). Never use age, gender, ethnicity, zip-as-proxy, or inferred credit |
| L13 | Data security | FTC Safeguards Rule | No real PII in the repo. Mask phone/email in UI (`+1 ***-***-4417`). Note in README: production needs encryption, MFA, vendor contract |

## 9. Design system

### Fallback tokens (replace with Step 0 values)
```css
:root {
  --brand: #5B2EFF;          /* primary violet: CTA, active nav, links */
  --brand-strong: #3F1FC2;   /* hover/pressed */
  --brand-soft: #EFEAFF;     /* tinted backgrounds, selected chips */
  --ink: #0E0E1A;            /* headings */
  --text: #3B3D4D;           /* body */
  --muted: #6B6E80;          /* secondary text */
  --canvas: #F7F7FB;         /* app background */
  --surface: #FFFFFF;        /* cards */
  --border: #E6E6EF;
  --success: #12B76A; --success-soft: #E7F8EF;
  --warning: #F79009; --warning-soft: #FEF3E2;
  --danger:  #F04438; --danger-soft:  #FDECEA;
  --hero-gradient: linear-gradient(135deg, #5B2EFF 0%, #8B5CF6 55%, #EC6AB8 100%);
  --radius-card: 16px; --radius-btn: 10px; --radius-pill: 999px;
  --shadow-card: 0 1px 2px rgba(16,24,40,.04), 0 4px 16px rgba(16,24,40,.06);
}
```
- Font: use the family found in Step 0. Fallback: `Inter` via `next/font/google`, weights 400/500/600/700.
- Type scale (mobile → desktop): H1 28→40/700, H2 22→28/700, H3 18→20/600, body 15→16/400, caption 12/500 uppercase tracking-wide for eyebrow labels.
- Look and feel, mirroring Spyne: white cards on a soft grey canvas, generous whitespace, bold dark headings, one violet primary action per screen, pill badges for status, gradient used only in the top hero band, inline SVG icons (lucide-react), stat blocks with a big number + short label, accordion FAQ-style "Show the math" sections.
- Light mode only for the prototype.

### Components (shadcn/ui based)
`AppShell`, `BottomTabBar` (mobile), `SideNav` (≥1024px), `StatBlock`, `UnitCard`, `UnitTable`, `RecommendationPill` (Hold = violet, Cut = amber, Wholesale = red, Watch = grey), `DaysBadge` (30–44 grey, 45–59 amber, 60+ red), `MathAccordion`, `BuyerMatchRow`, `GuardChecklist` (each rule as a row with ✓ / ✕ and reason), `ChatBubble` (agent / shopper / system-block), `Sheet` (bottom sheet on mobile, side panel on desktop), `Toast`, `EmptyState`, `DemoBanner`.

### Mobile rules
- Design at 390px first. Bottom tab bar with 5 tabs; desktop gets a left sidebar like a console.
- Tap targets ≥ 44px. No horizontal scroll. Tables become cards below 768px.
- Detail views open as bottom sheets on mobile.

## 10. Information architecture

| Route | Name | Primary user |
|---|---|---|
| `/` | Overview / demo tour | Reviewer |
| `/inventory` | Aged-Unit Review (hero screen) | Used-car manager |
| `/inventory/[vin]` | Unit detail sheet | Used-car manager |
| `/crm` | CRM lead screen with Baton panel (mock) | BDC rep |
| `/vini` | Vini conversation simulator with live Guard | Reviewer / BDC |
| `/compliance` | Guard audit log + consent ledger | Compliance |
| `/receipt` | Weekly Receipt email preview | GM |
| `/economics` | Unit economics calculator | Reviewer / Spyne |

Mobile tabs: Inventory · CRM · Vini · Compliance · More (Receipt, Economics, Overview).

## 11. Screen specs

### 11.1 `/` Overview
- Hero band with gradient: H1 "Every aging car might already have a buyer in your CRM." Sub: "Baton finds them before you cut the price, and hands them to Vini with a message that's safe to send."
- 3 stat blocks (from seed data): aging units, interest paid to date, units with zero matched buyers.
- 3 role cards: Used-car manager → `/inventory`; BDC → `/crm`; GM → `/receipt`.
- "Take the 90-second tour" button: a 5-step guided overlay pointing at the two demo moments.
- "How it fits Spyne" strip: Studio AI (media by VIN) → Baton (decide + guard) → Vini (converse) → CRM (task + note).

### 11.2 `/inventory` Aged-Unit Review (hero)
- Top summary: "15 cars past 30 days · $X interest paid · N need a decision today". Last-run timestamp of the nightly match ("Matched at 2:00 AM").
- Filter chips: All · 30–44 · 45–59 · 60+ · Zero buyers · Has engaged buyer.
- Sort: Risk (default) · Days in stock · Interest paid.
- **Mobile card**: photo, Year Make Model Trim, `DaysBadge`, total price, interest to date, "4 matched · 1 engaged", `RecommendationPill` with a one-line reason, primary action button.
- **Desktop table** with the same fields plus next scheduled cut and wholesale estimate.
- Risk score = `daysInStock/90 × 0.5 + (1 − min(engaged,3)/3) × 0.3 + (nextCutWithinDays ≤ 3 ? 0.2 : 0)`.

### 11.3 `/inventory/[vin]` Unit detail
- Header: media carousel (Studio AI mock), YMM, VIN (monospace), status chip (Available / Pending / Sold / In transit).
- **Recommendation card**: e.g. "Hold 10 days. 2 engaged buyers; a cut now gives away $500 you may not need to."
- **Show the math** accordion: daily interest, interest to date, estimated daily depreciation, front gross now, next ladder cut and date, wholesale estimate, and EV for each option (Section 12.2) side by side. Every assumption labelled "estimate" and editable in Settings.
- **Matched buyers** list (`BuyerMatchRow`): masked name, last interest ("Looked at 2021 RAV4 · May"), match reasons as chips ("Same body type", "Budget fits", "Lease ends in 2 months"), channel eligibility icon (SMS ✓ / Email only / Blocked + reason), engagement state.
- Actions: `Hold N days` · `Approve cut $X` · `Send to wholesale` · `Launch outreach to N buyers`. Launch runs each buyer through the Guard, shows a result summary ("6 queued for Vini, 2 email only, 1 blocked: quiet hours"), then emits Vini briefs and CRM tasks via adapters.
- Price ladder timeline: past cuts, next scheduled cut, "avoided" markers.

### 11.4 `/crm` CRM lead screen + Baton panel
- Left: a deliberately plain mock CRM lead screen (grey, generic; label "Your CRM (mock: VinSolutions / Tekion)") with a lead header, activity history, and the CRM's own **Task list**.
- Right (desktop) / bottom drawer (mobile): **Baton panel** in Spyne styling:
  - Matched car card with photo, total price token rendered, days in stock.
  - "Why this buyer": deterministic reason chips + one-line explanation (LLM, digit-free, Section 12.4).
  - Guard-approved draft message (read-only preview) with `GuardChecklist` collapsed.
  - Buttons: `Accept → add to my tasks` (writes a task into the mock CRM task list with a note), `Send via Vini`, `Not a fit` (records feedback, suppresses this pair).
- Lead switcher to cycle through 5 seeded leads, including one service-only (shows the block) and one opted-out.

### 11.5 `/vini` Conversation simulator with live Guard (demo moments live here)
- Left: lead + car picker. Centre: chat (`ChatBubble`), shopper types as the customer; agent replies come from the reply engine (Section 12.5). Right / bottom sheet: live `GuardChecklist` for the last outbound message.
- Control strip ("Demo controls"):
  - `Mark this car SOLD`
  - `Shopper asks about monthly payment`
  - `Shopper texts STOP`
  - `Jump clock to 9:30 PM shopper time`
- **Demo moment A (sold mid-chat):** car is marked sold → the next agent reply that would quote its price is blocked (red system bubble "Blocked: VIN sold 2 min ago") → the agent pivots to the next best matched available unit with its own guarded total price.
- **Demo moment B (payment question):** shopper asks "what would my monthly be?" → draft containing a payment is blocked (L9) → agent sends "Happy to help with payment options. A finance specialist will reach out with exact figures and all the terms." → a CRM task is created for F&I with the transcript.
- STOP → one confirmation message, contact suppressed group-wide, composer disabled with "Opted out at 9:12 PM. No further marketing messages."
- Quiet hours → messages queue with "Scheduled for 9:00 AM shopper time".

### 11.6 `/compliance` Audit log + consent ledger
- Table/cards of every send attempt: time, contact (masked), VIN, channel, result (Sent / Blocked / Queued / Rewritten), failed rules, price shown and its source ("Inventory feed v. 10:42 AM"), `retainUntil`.
- Filter by result and rule. Export CSV.
- Consent ledger tab: per contact: consent type, source, timestamp, disclosure text, suppression status and date.

### 11.7 `/receipt` Weekly Receipt (rendered as an email)
- Subject: "Baton weekly receipt · Lakeside Motors · Nov 23–29".
- Rooftop section (leading indicators only): aging units decided, cuts avoided ($), buyers matched, engaged, appointments, shows.
- Network section: "Across N simulated Spyne rooftops, contacted buyers bought at X% vs Y% in the holdout (95% CI a–b)." If the CI includes zero, say "Not yet significant".
- Footer line: "Sold-unit lift is not shown per rooftop: one store's holdout is too small to measure honestly."

### 11.8 `/economics` Calculator
Inputs and formulas from Section 7, with "Base" and "Pessimistic" preset toggles, outputs as `StatBlock`s, and a short assumptions list citing the debate reasoning.

## 12. Logic specs (pure TypeScript in `src/lib/`, unit tested)

### 12.1 Match engine `matchEngine.ts`
```ts
match(units: Unit[], contacts: Contact[], now: Date, policy: Policy): Match[]
```
- Eligible units: `status === "available" && daysInStock >= 30`.
- Eligible contacts: not suppressed, has stated interest, last contact ≥ 14 days ago, `consent.type !== "none"` (eligibility for SMS vs email is decided later by the Guard).
- Score (0–100), weights in `policy.ts`:
  - Body type match 25 · make/model family match 20 · price within stated budget band ±10% → 25, ±20% → 12 · year within desired range 10 · mileage ≤ stated max 10 · timing signal (lease end within 90 days, or inquiry 30–180 days ago) 10.
- Threshold ≥ 55. Top 1 car per contact (frequency cap). Output `reasons: ReasonCode[]` (e.g. `BODY_MATCH`, `BUDGET_FIT`, `LEASE_ENDING`).
- **Holdout:** `hash(contactId + rooftopId) % 100 < 15` → `holdout: true` (never contacted, counted for lift).
- Deterministic: same inputs → same output.

### 12.2 Decision engine `decisionEngine.ts`
For each aging unit:
- `dailyInterest = unitCost × floorplanAPR / 365`
- `interestToDate = dailyInterest × daysInStock`
- `dailyDep = listPrice × monthlyDepRate / 30` (default `monthlyDepRate = 1.5%`, labelled estimate)
- `frontGross = listPrice − unitCost − reconCost`
- `pSale14 = clamp(base(segment) + 0.15 × engaged + 0.04 × matched, 0, 0.8)`; `base` default 0.2.
- `EV_hold(N=14) = pSale14 × frontGross − N × (dailyInterest + dailyDep)`
- `EV_cut = clamp(pSale14 + 0.15, 0, 0.9) × (frontGross − nextCut) − 14 × (dailyInterest + dailyDep)`
- `EV_wholesale = wholesaleEstimate − unitCost`
- Recommendation = max EV, with guardrails: `daysInStock ≥ 90` → never Hold; `engaged ≥ 1 && daysInStock < 60` → never Wholesale.
- `holdDays`: 7 if matched > 0 and engaged = 0; 10–14 if engaged ≥ 1.
- Output: `{ action, holdDays?, cutAmount?, reasonLine, math: {...all intermediates} }`. `reasonLine` comes from templates, never the LLM.
- `cutsAvoided` counter: when the user approves Hold on a unit whose ladder cut was due, add the ladder cut to "avoided" once the car sells (simulate with a seeded outcome).

### 12.3 Compliance Guard `guard.ts`
```ts
check(draft: Draft, ctx: { contact, unit, channel, now, thread, inventoryFeed }): GuardResult
type GuardResult = { allowed: boolean; action: "send" | "block" | "queue" | "rewrite";
  checks: { rule: RuleId; pass: boolean; detail: string }[]; finalText?: string; scheduledFor?: Date; log: AuditEntry }
```
Order: L3 suppression → L1/L2 consent → L4 quiet hours (queue, not block) → L5 frequency → L8 live VIN status (re-read the feed at check time) → L9 payment/finance terms → **free-number scan** (any `$`, digit groups, or words like "thousand" outside tokens in LLM-written spans → block) → L6/L7 resolve `{{TOTAL_PRICE:VIN}}` and append "plus tax, title and registration" → L10 disclosure on first message → append "Reply STOP to opt out." on marketing SMS → write `AuditEntry` with `retainUntil`.

- If L8 fails because the VIN sold and the thread has a next-best match → `action: "rewrite"` with the alternative unit (re-run the full Guard on the rewrite).
- If L9 fails → `action: "rewrite"` to the F&I handoff template and emit a CRM task.
- Price tokens are the **only** way a price can appear in an outbound message.

### 12.4 LLM usage (small, optional, safe)
Two calls only, both via the Vercel AI SDK with a provider set by env (any cheap fast model). Both must work with **no API key** via deterministic fallbacks ("Demo mode" badge in the header).
1. `explainMatch(reasons, unitSummaryWithoutNumbers)` → ≤ 18 words, plain English. Validate with zod and reject output containing digits or `$`; fall back to a template.
2. `classifyReply(text)` → one of `interested | vehicle_question | price_objection | payment_question | trade_in | bought_elsewhere | wrong_person | stop | other`. **Rules run first** (STOP keywords, payment regex) and short-circuit; the LLM only handles the rest.
Cost note for the README: ~2 short calls per conversation, roughly under a cent each on a small model.

### 12.5 Reply engine `replyEngine.ts` (Vini stand-in)
Deterministic templates per intent, filled from structured data, always passed through the Guard:
- `interested` → offer 2 test-drive slots (next two open slots within quiet hours).
- `vehicle_question` → answer from VIN facts (service records count, last service, one-owner flag, features). This is the "context, not 'I'll email the Carfax'" moment.
- `price_objection` → acknowledge, restate total price token, offer human follow-up. Never negotiate.
- `payment_question` / `trade_in` → human handoff template + CRM task.
- `bought_elsewhere` / `wrong_person` → polite close + suppress this contact from sales outreach.
- `stop` → confirmation + global suppression.

### 12.6 Adapters `src/lib/adapters/`
```ts
interface CrmAdapter { createTask(t: CrmTask): Promise<void>; writeNote(leadId: string, note: string): Promise<void> }
interface ViniAdapter { sendBrief(b: ViniBrief): Promise<{ threadId: string }> }
interface StudioAdapter { getMedia(vin: string): Promise<Media[]> } // mirrors Spyne Studio API concepts: VIN, dealerVinId
interface MessagingAdapter { send(m: OutboundMessage): Promise<void> } // Twilio later; mock now
```
Mocks write into the app store and show a toast ("Task added to VinSolutions (mock)"). `ViniBrief` = `{ contactId, vin, reasons, vinFacts, mediaUrls, priceToken, guardCheckId }`.

## 13. Data and state

### 13.1 Models (`src/lib/types.ts`)
- `Rooftop { id, name, city, state, timezone, docFeeMax, mandatoryAddOns[], floorplanAPR }` · seed: "Lakeside Motors, Dallas TX" and "Lakeside Motors, Sacramento CA" (fictional, one CA store so CARS Act rules are visible).
- `Unit { vin, rooftopId, year, make, model, trim, body, miles, color, listPrice, unitCost, reconCost, acquiredAt, status, statusChangedAt, priceLadder[{day, cut}], wholesaleEstimate, vinFacts{ owners, serviceRecords, lastServiceAt, accidents, features[] }, media[] }`
- `Contact { id, rooftopId, firstName, lastNameInitial, phoneMasked, emailMasked, timezone, interest{ bodies[], makes[], models[], budgetMin, budgetMax, yearMin, maxMiles, leaseEndsAt? , lastInquiryAt, lastVehicleViewed }, consent{ type: "marketing_written"|"service_only"|"none", source, timestamp, disclosureText }, suppression{ status: "active"|"opted_out", at?, keyword? }, lastMarketingAt? }`
- `Thread`, `Message { direction, channel, text, createdAt, guardCheckId? }`, `AuditEntry`, `CrmTask`, `Decision`.

### 13.2 Seed data (`src/data/seed.ts`, generated by `scripts/seed.ts` with a fixed random seed)
- 2 rooftops, 40 units (18 aging: 6 in 30–44, 7 in 45–59, 5 in 60+; at least 3 with zero matched buyers; 1 in transit; 2 pending).
- 150 contacts: ~60% `marketing_written`, 25% `service_only`, 15% `none`; 4 already opted out; timezones across ET/CT/MT/PT.
- VINs: 17 characters, valid check digit. Names, phones, emails fake and masked.
- Media: local images in `/public/cars/{vin}/` if provided; otherwise a clean SVG car silhouette tinted by colour with "Studio AI preview" label. No scraped or copyrighted images.
- 6 pre-baked threads, including the two demo scenarios.

### 13.3 State
- Zustand store hydrated from seed; persisted to `localStorage` (wrapped in try/catch) so a reviewer's demo actions survive refresh. "Reset demo" button in settings.
- Server routes only for the LLM calls: `POST /api/explain`, `POST /api/classify`.
- A `clock` in the store (default real time, overridable by demo controls) so quiet hours and days-in-stock are testable.

## 14. Build plan (3.5 days)

| When | Deliverable | Done when |
|---|---|---|
| Day 1 AM | Step 0 tokens; Next.js 14 (App Router, TS strict), Tailwind, shadcn/ui, lucide, zustand, zod, date-fns-tz, Vitest; AppShell with bottom tabs + side nav | Deploys to Vercel; tokens applied |
| Day 1 PM | Types, seed script, match engine, decision engine + tests | `npm test` green; seed reproducible |
| Day 2 AM | Guard + tests for every rule L1–L13 that is code-enforceable | Each rule has a passing and failing test |
| Day 2 PM | `/inventory` + `/inventory/[vin]` with math accordion and Launch outreach | Works at 390px and 1440px |
| Day 3 AM | `/vini` simulator with both demo moments, reply engine, classifier (rules + LLM fallback) | Demo A and B reproducible in 3 clicks each |
| Day 3 PM | `/crm` panel with task write-back; `/compliance` log + ledger | Every send attempt visible in the log |
| Day 4 AM | `/receipt`, `/economics`, `/` overview + tour; README; Lighthouse pass | Mobile Lighthouse ≥ 90; no console errors |
| Day 4 PM | Record demo video (Section 16) and submit | |

If time slips, cut in this order: guided tour → CSV export → `/receipt` network CI (show static text) → `/economics` presets.

## 15. Testing and acceptance

Vitest unit tests (minimum):
- Match: same input → same output; service-only contact matched but flagged email-only/blocked for SMS; frequency cap holds; holdout ≈ 15% on 1,000 synthetic contacts.
- Decision: 95-day unit never "Hold"; unit with engaged buyer under 60 days never "Wholesale"; math fields sum correctly.
- Guard: each of STOP/QUIT/END/REVOKE/OPT OUT/CANCEL/UNSUBSCRIBE suppresses; 9:30 PM local queues to 9:00 AM next allowed day; Sunday and federal holiday queue; sold VIN blocks/rewrites; "$389/mo" blocked and rewritten to F&I; LLM span containing a digit blocked; total price = list + max doc fee + mandatory add-ons and never minus rebates; first message contains disclosure and total price; audit entry has `retainUntil` = +2 years.

Manual acceptance:
- Every screen usable at 390px with no horizontal scroll.
- With no API key, the whole app works and shows "Demo mode".
- No real PII, no Spyne logos or copied assets in the repo.

## 16. Demo video script (2.5–3 min)

1. **0:00 Problem (20s):** "Dealers lose money on two leaks that never meet: cars aging on the lot and buyers going cold in the CRM."
2. **0:20 Aged-Unit Review (40s):** open a 52-day unit. Show 2 engaged buyers, open "Show the math", hit Hold 10 days instead of a $500 cut. "This replaces the Monday spreadsheet."
3. **1:00 Launch outreach (20s):** 6 queued for Vini, 2 email-only, 1 blocked for quiet hours. Open `/compliance` briefly.
4. **1:20 Demo moment A (25s):** in `/vini`, mark the car sold mid-chat; Guard blocks; agent pivots to the next match.
5. **1:45 Demo moment B (20s):** shopper asks for a monthly payment; Guard blocks; F&I task appears in the CRM.
6. **2:05 CRM panel (15s):** BDC accepts a match; task lands in the CRM's own list. "No new dashboard."
7. **2:20 Economics (25s):** conservative case: ~$3,100 dealer value on a $399 add-on, ~50% Spyne margin; "standalone wouldn't be viable, so it's a Vini add-on."
8. **2:45 Close (15s):** what I cut and why (voice, separate agent, AI pricing), and what I'd test first with a real dealer.

## 17. Risks and open questions

- Match quality depends on how much stated preference CRMs actually hold; first pilot should measure match coverage per rooftop.
- Dealers may override "Hold" out of habit; track override rate.
- Consent provenance in real CRMs is messy; production needs a consent import and reassigned-number check.
- Depreciation and sale-probability parameters are estimates; calibrate on Spyne's network data.
- Legal requirements are summarised from public 2026 guidance; production needs counsel review per state.

## 18. Repo structure
```
/src/app/(app)/{inventory,inventory/[vin],crm,vini,compliance,receipt,economics}/page.tsx
/src/app/page.tsx
/src/app/api/{explain,classify}/route.ts
/src/components/{ui,shell,inventory,crm,vini,compliance,common}/
/src/lib/{types.ts,policy.ts,matchEngine.ts,decisionEngine.ts,guard.ts,replyEngine.ts,classifier.ts,holidays.ts,vin.ts,format.ts}
/src/lib/adapters/{crm.ts,vini.ts,studio.ts,messaging.ts}
/src/store/useBaton.ts
/src/data/seed.ts
/scripts/{seed.ts,extract-spyne-style.mjs}
/tests/*.test.ts
/docs/{spyne-tokens.json,decisions.md}
README.md
```

`README.md` must include: the one-line pitch, a 6-line "what I built and what I cut", the architecture diagram (Mermaid: Studio AI → Baton match + decision → Guard → Vini → CRM), how to run (`npm i && npm run dev`, optional `AI_PROVIDER` and API key env), the compliance table (Section 8, short), unit economics (Section 7, short), and "What I'd do next with a real dealer".

`docs/decisions.md`: the internal debate summary (Builder vs CFO) and the 3 conditions it ended on: consent and live price truth, honest pooled measurement, outputs land in existing tools.
