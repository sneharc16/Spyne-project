# Baton extensions: design brainstorm

Six ideas that make Baton a stronger product. Each one reuses an engine that already exists (match, decision, Guard) instead of adding a new system. They ship in three builds:

| Build | Theme | Ideas | Question it answers |
|---|---|---|---|
| **1** | Group pricing | Transfer between stores · Price-drop alerts | "Is there a better move than hold / cut / wholesale?" |
| **2** | Demand | Buy list · Service-lane acquisition · Studio reshoot flags | "What should we buy, and is the car or the photos the problem?" |
| **3** | Evidence | CSV import · 90-day replay · Day-1 consent report | "Does this work on *my* data?" |

Principles carried over from the PRD: deterministic code for anything that touches money or compliance; every estimate labelled and editable; outputs land in existing tools (CRM tasks, Vini briefs, email); nothing is contacted without the Guard; honest measurement over flattering numbers.

---

## Build 1 · Group pricing

### 1A. Transfer: a fourth option next to hold, cut and wholesale

**Insight.** Dealer groups own several stores, but each store's buyers sit in that store's CRM. A car can have zero buyers where it is parked and several 35 miles away. Pricing tools look at the market, not at the group's own buyers, so they can't see this. Today the move is decided by gut feel on a group call, if at all.

**Who and when.** The used-car manager, during the same Aged-Unit Review. The group used-car director gets the transfer list in the weekly receipt. *Task deleted:* the weekly "anyone want my Accord?" thread between stores.

**Data added.**
- `Rooftop.lat / lng`, so distance can be computed.
- A third fictional store, **Lakeside Motors, Fort Worth TX**, 32 miles from Dallas, with a handful of fresh units and its own CRM buyers. Sacramento stays: it is the honest counter-example, where a transfer across 1,700 miles almost never pays.
- The seed extension is appended with its own random stream, so every PRD-era value (VINs, prices, the demo RAV4) stays byte-identical.

**Cross-store demand.** For an aging unit *u* at store A, and each other store B in the same group:
- `buyersAt(B, u)` = contacts at B who are eligible (same rules as matching: consent ≠ none, not suppressed, past the 14-day cooldown) with `score(u, c) ≥ 55`, **and** for whom *u* would beat their current best local option. That means score(u) > the best score among B's eligible units. Buyers who are already well served at B don't count, so cars aren't moved to steal B's own sales.
- Engaged buyers at B are 0 by definition: nobody at B has been told about this car.

**Transfer economics (estimates, editable).**
- `roadMiles = haversine(A, B) × 1.2` (road factor)
- `transportCost = $95 + $0.85 × roadMiles` (carrier quote proxy)
- `transitDays = 1 + ceil(roadMiles / 450)`
- `pSale14_B = clamp(base + 0.04 × buyersAt(B), 0, 0.8)` (the existing formula, with 0 engaged)
- `EV_transfer(B) = pSale14_B × (frontGross − transportCost) − (14 + transitDays) × carryPerDay`
- Destination total price = list + **B's** doc fee + **B's** mandatory add-ons (L6 is per store, and Fort Worth has no window etch).

The best B is compared with hold, cut and wholesale in the same max-EV step.

**Guardrails.**
- Never transfer a car that has an engaged buyer at its current store. Someone is mid-conversation; moving the car would break a live deal.
- Never transfer a car on day 90 or later. A 90-day car is a wholesale-or-cut conversation, and the transit days alone make it older.
- Never transfer when buyersAt(B) = 0.
- Never transfer pending, sold or in-transit cars.

**Approving a transfer.** The status changes to `in_transit` with an ETA, `rooftopId` changes to B, and the audit trail records the move. While in transit, the Guard's L8 blocks outreach (availability can't be promised yet), and the L11 placeholder-media label applies. A CRM task is created for B's BDC: "Arriving Thu: 4 of your buyers fit this car." On arrival (simulated by the clock passing the ETA), the unit becomes available at B, and the nightly match picks up B's buyers as normal.

**UI.**
- A new RecommendationPill **Transfer** (info blue).
- Unit detail gets a "Buyers at other stores" card: per store, the buyer count, road miles, cost, days and EV.
- The math accordion gets a fourth EV card.
- The table's action column shows "Transfer to Fort Worth".

**Risks and limits.** Buyers at B may not want to drive to A, which is exactly why the car moves. Transport quotes vary; the cost is an estimate. Store P&L politics (who gets the gross) is a policy question, noted in the README.

**Tests.** Cross-store counting excludes buyers already served at B. EV formula. Each guardrail. Sacramento never wins at seeded costs. Destination price uses B's fees. An approved transfer blocks outreach while in transit.

### 1B. Price-drop alerts: one action instead of two

**Insight.** When a cut is approved, some CRM buyers who were *just* outside their budget now fit. Today nobody tells them, because the cut and the outreach live in different tools.

**Who.** Approving a cut in Baton immediately shows: "3 buyers now fit their budget. Preview alerts."

**Logic.**
- `newlyInBudget` = eligible contacts at the unit's store whose budget band (±10%, the BUDGET_FIT rule) did **not** contain the old list price and **does** contain the new one, and whose new total score is ≥ 55.
- Buyers already in a conversation about this car get the alert as a **reply in that thread** (not new outreach, so L5 doesn't apply; the price token shows the new total).
- Everyone else gets **new outreach** through the full Guard, so the frequency cap, consent, quiet hours and so on all apply.

**New compliance rule, L14: former-price ("was / now") claims.** Saying "was $26,995, now $26,495" is a *former price comparison*.
- FTC Guides Against Deceptive Pricing, 16 CFR 233.1: the former price must be one the car was actually offered at, openly and in good faith, for a reasonably substantial period.
- California Business & Professions Code §17501: a former price may not be advertised unless it was the prevailing price within the **three months** before the ad.

Enforcement in the Guard:
- A price-drop draft may contain `{{WAS_PRICE:VIN}}`. The Guard reconstructs the unit's price history from its acquisition date and cut dates.
- It resolves the token only if the immediately prior price was in effect for at least **28 days** (policy estimate for the FTC's "reasonably substantial period"), **and**, at a California store, that price was in effect within the **90 days** before the send (§17501 recency). Counsel to confirm per state.
- Otherwise the Guard removes the comparison clause, fails L14 with a reason, and rewrites. The message still sends, with only the new total price.

**Tests.**
- Budget band crossing.
- A buyer already in a thread gets a reply; others get outreach.
- L14 resolves for a Dallas car whose prior price stood 30 days; strips it when the prior price stood under 28 days; strips it at a California store when the former price ended more than 90 days ago.
- The WAS token is never resolvable without a cut.

---

## Build 2 · Demand

### 2A. Buy list: the match engine run in reverse

**Insight.** Baton asks "who should buy this car?" The same data answers "which cars do our buyers want that we don't have?". That is a sourcing signal no auction tool has, because it comes from the store's own CRM, not market averages. Buying right means fewer cars age at all.

**Who.** The used-car manager or buyer, before an auction run or a trade-in appraisal. *Task deleted:* guessing the auction list from last month's sales.

**Logic.**
- **Demand unit:** every active contact (not opted out, not sales-suppressed) with a stated model or make + body. Consent is **not** required to *count* demand, because nobody is contacted; it is internal analytics. Fair matching still holds (L12): only stated preferences are used, and only aggregated counts are shown.
- **Cluster key:** store × make × model (or make × body when no model is stated).
- **Asked-for gap:** buyers in the cluster with **no available unit of that model** at their store.
- **Strong gap:** the subset whose best score against *any* available unit at the store is below 55, meaning they have no acceptable substitute either.
- **Per-cluster profile (medians):** budget band, minimum year, maximum miles, and timing share (lease ending within 90 days, or shopped in the last 30–180 days).
- **Bid ceiling (estimate, editable):** `targetRetail = median budget midpoint`; `ceiling = targetRetail − recon ($1,000) − target front gross ($2,000) − 30 days of carry`. It is deterministic and labelled as a ceiling, not a price.
- **Rank:** `(strongGap + 0.5 × (askedGap − strongGap)) × (0.5 + timingShare)`. Buyers with no substitute count fully; buyers who'd accept something on the lot count half. Clusters with fewer than 3 buyers are hidden (noise, and privacy: no cluster small enough to point at one person).

**Actions.**
- "Add to auction watchlist" sends a mock Sourcing adapter call and creates a CRM task for the buyer.
- Then: "When you acquire one, these N buyers are pre-matched." They are picked up by the next nightly match automatically.

### 2B. Service-lane acquisition, with no message sent

**Insight.** Customers who only consented to service messages can't receive sales texts (L2). But the car they bring in for service may be exactly what the CRM's buyers want. The compliant channel is a person in the service lane, at a visit the customer already booked.

**Data added.** `Contact.ownedVehicle` (year, make, model, miles, next service date) for service customers, in the appended seed. In production this comes from the DMS service history.

**Logic.** An owned vehicle is an opportunity when it matches a buy-list cluster at the same store (same model, or same make and body), year ≥ the cluster's minimum year, miles ≤ the cluster's maximum, and the next service visit is within 30 days.
- The offer ceiling is the cluster's bid ceiling, adjusted by −$100 per 1,000 miles above the cluster median miles (estimate).

**Compliance.** No message is drafted and the Guard is never asked. Instead, the service advisor gets a CRM task: "At Thursday's visit, ask if they'd consider selling; 9 buyers want this car; don't exceed $X." The UI says it explicitly: *No message will be sent (service-only consent, L2).*

### 2C. Studio reshoot before a cut

**Insight.** Some cars sit not because of price but because the listing looks bad: few photos, no interior shots, mixed backgrounds. Cutting price on a badly photographed car gives money away to fix a media problem. This is also where Baton earns Spyne its core product.

**Data added (Studio API concepts, mocked):** `unit.mediaQuality = { photoCount, hasInterior, has360, consistentBackground, shotAt }` and `unit.vdpViews7d`.

**Logic.**
- `mediaScore` (0–100) = photo coverage (min(photoCount / 30, 1) × 40) + interior 20 + 360 view 15 + consistent background 25.
- **Weak response** = VDP views below the median for that body type, **or** ≥ 3 buyers contacted and 0 engaged.
- **Flag "Reshoot before you cut"** when the unit is aging and available, mediaScore < 70, the response is weak, and a ladder cut is due within 7 days.
- The decision engine is **not** changed: the flag is advice shown next to the recommendation, because the lift from a reshoot is an estimate, not a measured number.

**Action.** "Request reshoot in Spyne Studio" sends a mock StudioAdapter `requestReshoot`. The unit is marked "reshoot requested", with a suggestion to defer the cut 3 days.

**Measurement.** The receipt will report reshoot-flagged units as a group, never as an individual "this reshoot sold the car" claim.

**UI.** A new `/sourcing` route (in More and the sidebar) with Buy list and Service lane tabs. A "Media gap" chip and filter on the Aged-Unit Review, and a reshoot card on the unit detail page.

**Tests.**
- Cluster gap counts.
- A strong gap excludes buyers who have a substitute.
- Clusters under 3 buyers are hidden.
- Bid ceiling formula.
- A service opportunity requires a visit within 30 days and never creates a draft.
- mediaScore formula, and the flag needs all four conditions.

---

## Build 3 · Evidence

### 3A. CSV import, processed in the browser

**Two files:**
- `inventory-history.csv`: vin, year, make, model, trim, body, miles, acquired_at, initial_list, unit_cost, recon_cost, price_events (`2026-09-12:500;2026-10-07:500`), disposition (retail | wholesale | in_stock), disposed_at, buyer_contact_id.
- `contacts.csv`: id, first_name, last_name_initial, phone_last4, email, consent_type, consent_source, consent_timestamp, disclosure_text, opted_out, opted_out_at, bodies, makes, models, budget_min, budget_max, year_min, max_miles, lease_ends_at, last_inquiry_at, last_vehicle_viewed.

**Approach.**
- Header aliases cover common CRM export names (e.g. `Stock VIN`, `Consent Type`).
- A small RFC 4180 parser (quotes, commas, newlines) feeds a zod row validator with per-row errors ("row 14, budget_max: not a number").
- Rows with errors are skipped and listed.

**Privacy (L13).**
- Files are parsed **in the browser** and never uploaded or persisted.
- Phones are reduced to their last 4 digits and emails are masked immediately after parsing.
- Sample files (generated from the seed, fictional) can be downloaded and re-uploaded.

### 3B. 90-day replay: what would Baton have done?

**Question.** For every price cut the dealer actually made in the last 90 days, what would Baton have recommended *on that day*, and what happened next?

**Avoiding look-ahead bias.** At decision date *t*, the replay uses only:
- units in stock on *t*, at their price on *t*;
- contacts whose last inquiry is on or before *t*;
- engaged = 0, since conversation history isn't in the export, which is conservative.

The buyer of the car is used **only** to score the outcome, never the decision.

**Classification of each cut event.**

| Baton on day t | What happened | Verdict |
|---|---|---|
| Cut | (dealer cut) | Agreed |
| Hold N days | Sold within N days to a buyer Baton had matched on day *t* | **Avoidable cut**: the buyer was already in your CRM |
| Hold N days | Sold within N days to someone else | Unclear: can't know whether it would have sold without the cut |
| Hold N days | Not sold within N days | **Hold would have failed**: cost = N × carry |
| Wholesale | Eventually wholesaled anyway | Earlier wholesale saves carry: cost of waiting = days × carry |
| Wholesale | Sold retail | Baton too pessimistic |

**Summary.**
- Agreement rate.
- A conservative net of avoidable cuts − failed-hold carry, and an optimistic net that also counts the unclear cases. Shown as a **range**, never a point estimate.
- Wholesale calls are listed separately.

**Calibration.**
- Compare Baton's predicted post-cut 14-day sale probability (`pSaleAfterCut`, the right comparison because the dealer did cut) with the observed 14-day sale rate on the same cars.
- Show reliability bins and a Brier score, and suggest a base-rate adjustment (clamped to ±10 pts).
- "Apply to my estimates" writes it to Settings: the replay tunes the model it evaluates, in the open.

### 3C. Day-1 consent report

**Insight.** The first conversation with a dealer is "can we even text your customers?" The report answers it from their own export in seconds, and is useful even if they never buy.

**Report.**
- **Textable today:** complete written consent and not opted out.
- **Email only:** written consent record incomplete.
- **Service only:** sales-blocked.
- **No consent.**
- **Opted out.**
- Each "can't" bucket comes with *why* and *fix*. For example: "212 records from 'Showroom tablet' have consent without disclosure text; your form version may predate the disclosure."

**Data quality checks.**
- Consent without a timestamp.
- The same phone on several records.
- Consent older than 12 months: re-check against the FCC Reassigned Numbers Database before texting.

**Match coverage (PRD risk #1).** The share of contacts with usable stated preferences (body or make, and a budget). Plus **matchable buyers**: textable, has preferences, and not contacted in the last 14 days.

**Output.** A printable page. Numbers only, with no names in the report. It runs on the demo CRM by default, or on an uploaded `contacts.csv`.

**UI.** A new `/onboard` route ("Your data"), with tabs: Consent report | 90-day replay. A "Sample data" badge shows until files are uploaded.

**Tests.**
- The CSV parser handles quotes, embedded newlines and alias headers, and reports row errors.
- Masking is applied on import.
- Replay: no look-ahead (a contact who inquired after *t* never counts); classification table rows; conservative ≤ optimistic.
- Calibration bins and Brier score.
- Consent buckets sum to the total; duplicate-phone detection.

---

## Deliberately not doing

- **No auto-transfer and no auto-cut.** Baton recommends; people approve.
- **No per-rooftop lift claims** from the replay. It reports counts of specific cases, not causal lift.
- **No "was/now" claim** without a bona fide former price.
- **No sourcing signal from protected attributes.** Clusters only ever show aggregates of 3 or more buyers.
- **No server-side storage of uploaded files.**
