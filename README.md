# Baton

**A car-first, compliance-safe agentic layer for Spyne Dealer OS.** *(a concept for Spyne Dealer OS)*

> Pricing tools see market demand. Only your CRM sees your own buyers. **Baton tells the used-car manager, for every aging car, whether a real buyer already exists before he cuts the price, and hands that buyer to Vini with a compliance-safe message.**

The full build spec is in [`Baton_PRD.md`](./Baton_PRD.md). Design tokens were extracted from spyne.ai in Step 0 ([`docs/spyne-tokens.json`](./docs/spyne-tokens.json) → [`src/styles/tokens.css`](./src/styles/tokens.css)).

## What I built and what I cut

1. **Aged-Unit Review** (`/inventory`): one hold / cut / wholesale call per aging VIN, with every number in "Show the math".
2. **Car-first match engine**: buyers from the CRM matched on stated preferences only, with a 15% pooled holdout.
3. **Compliance Guard**: every outbound message checked against 13 rules. Two live demo moments in `/vini` (sold mid-chat, payment question).
4. **Integration seams**: typed adapters for Vini, Studio AI, CRM and messaging, with mocks. Outputs land in the CRM's own task list.
5. **Weekly Receipt + honest economics**: leading indicators per rooftop; sold-unit lift only at network level, with a CI.
6. **Cut**: voice, a separate chat agent, live integrations, AI-written prices or payments, credit-based matching, texting service-only customers, a GM dashboard, a database and auth. Reasons are in [`docs/decisions.md`](./docs/decisions.md).

## Extensions (beyond the PRD)

Designed in [`docs/extensions.md`](./docs/extensions.md) and built in three steps, each reusing an existing engine:

| Build | What | Where |
|---|---|---|
| 1 · Group pricing | **Transfer** as a fourth option (buyers at another store in the group, priced with transport cost and days); **price-drop alerts** after a cut, with a new Guard rule **L14** for honest "was / now" claims (FTC 16 CFR 233.1, CA §17501) | `/inventory/[vin]` |
| 2 · Demand | **Buy list** (the match engine in reverse, with strong vs substitutable gaps and a bid ceiling); **service-lane acquisition** (in person only, L2); **Studio reshoot** advice before a cut | `/sourcing`, `/inventory` |
| 3 · Evidence | **CSV import** in the browser (masked on read); **90-day replay** of every real price cut with no look-ahead, case counts and calibration; **day-1 consent report** | `/onboard` |

A third fictional store (Fort Worth) and the extra seed data are appended on separate random streams, so every PRD-era value is unchanged. Sample exports for `/onboard` are in `public/samples/` (`npm run samples`); they are synthetic, and the page says so.

## Photos

Car photos are real photographs from **Wikimedia Commons**, used under open licenses (CC0, public domain, CC BY, CC BY-SA; no non-commercial or no-derivatives files). `npm run photos` searches Commons per model, keeps only shots from the right model generation, resizes them to WebP with a tiny blurred placeholder, and writes `src/data/photos.ts` plus [`public/cars/CREDITS.md`](./public/cars/CREDITS.md). Every photo in the app has a tappable credit (author + license) and is labelled **"Representative photo"**: it shows the model, not the exact vehicle in the demo (L11 honest media). In production these would be the dealer's own Studio AI shots of each VIN.

## Architecture

```mermaid
flowchart LR
  S["Studio AI<br/>media by VIN"] --> M["Baton match engine<br/>car-first, stated prefs"]
  CRM0[("CRM contacts<br/>+ consent")] --> M
  INV[("Inventory feed")] --> D["Baton decision engine<br/>hold / cut / wholesale"]
  M --> D
  D --> G{"Compliance Guard<br/>L1–L13"}
  INV -. live VIN re-read .-> G
  G -- send / queue / rewrite --> V["Vini<br/>converses"]
  G -- block --> LOG[("Audit log<br/>kept 2 years")]
  V --> G
  V --> CRM["CRM<br/>task + note"]
  G --> LOG
```

Everything that touches money or compliance is deterministic TypeScript in `src/lib/` (match engine, decision engine, Guard, reply engine) and is unit tested. An LLM writes at most a digit-free "why this buyer" line and classifies shopper replies. Prices reach a message only through `{{TOTAL_PRICE:VIN}}` tokens that the Guard resolves against the live feed.

## Run it

```bash
npm i && npm run dev        # http://localhost:3000
npm test                    # Vitest: match, decision, Guard (every rule), conversation, economics, seed
npm run seed                # regenerate src/data/seed.ts (fixed PRNG seed, byte-identical)
npm run samples             # regenerate public/samples/*.csv for the /onboard demo
npm run extract-style       # Step 0: re-extract Spyne design tokens (needs network + Playwright)
```

The app runs fully without any API key and shows a **Demo mode** badge. Deterministic fallbacks then handle both AI calls. To turn the AI calls on:

```bash
AI_PROVIDER=anthropic           # default; any other value = demo mode
ANTHROPIC_API_KEY=...           # server-side only
AI_MODEL=claude-haiku-5-5       # optional; a cheap, fast model is enough
```

Cost: about 2 short calls per conversation, roughly under a cent each on a small model. STOP and payment messages never reach the model; rules handle them first.

Deploy: import the repo in Vercel (framework preset: Next.js). No other configuration is needed.

## Compliance by design (the Guard enforces these in code)

| # | Rule | Enforcement |
|---|---|---|
| L1 | Written consent for marketing texts (TCPA) | SMS only with `marketing_written` + source, timestamp, disclosure; otherwise email or skip |
| L2 | Service-only consent ≠ sales | Blocked on every channel |
| L3 | Opt-out keywords (FCC revoke-all, Nov 25 2026) | Instant group-wide suppression; one confirmation only |
| L4 | Quiet hours | 9 AM–8 PM contact-local, Mon–Sat, no federal holidays; queued, not dropped |
| L5 | Frequency | 1 marketing touch and 1 featured car per 14 days |
| L6 | Full price (FTC, CA CARS Act) | List + max doc fee + mandatory add-ons; rebates never subtracted; "plus tax, title and registration" |
| L7 | First written message carries the price; keep 2 years | Auto-inserted; `retainUntil = sentAt + 2y` |
| L8 | No misrepresenting availability | VIN status re-read at send; sold → rewrite to next match, else block |
| L9 | No payment quotes from automation (CARS Act, Reg Z) | Blocked and rewritten to the F&I handoff, plus a CRM task |
| L10 | Bot disclosure (ME, NJ, UT) | First message in every thread |
| L11 | Honest media | Same-VIN media only; in-transit units say "Placeholder image" |
| L12 | Fair matching (ECOA caution) | Stated preferences only; no age, gender, ethnicity, zip or credit |
| L13 | Data security (FTC Safeguards) | No real PII in the repo; phones/emails masked; outbound PII blocked |
| L14 | Former-price claims (FTC 16 CFR 233.1; CA §17501) | "Down from $X" only if the former price stood 28+ days and, in CA, within the last 90 days; otherwise removed |

**Production needs:** encryption at rest and in transit, MFA for staff, a vendor contract (FTC Safeguards Rule), a consent import with reassigned-number checks, and review by the dealer's counsel per state. *Prototype. Final sign-off belongs to the dealer's counsel.*

## Unit economics (conservative case, `/economics`)

| | Base | Pessimistic |
|---|---|---|
| Dealer value / rooftop / month | **$3,118** | $816 |
| Dealer ROI on $399 | 7.8× | 2.0× |
| Spyne gross margin | 50% | 45% |

`dealerValue = contacts × conv × incrementalShare × gross + cutsAvoided × cutSize + interestSaved`. Spyne's bigger payoff is lower Vini churn; **standalone Baton would not be margin-viable**, so it ships as a Vini add-on.
*(The PRD quotes "~$700" for the pessimistic case; its own inputs give $816, and the app shows the computed value.)*

## What I'd do next with a real dealer

1. **Measure match coverage per rooftop first.** How many aging units have ≥1 buyer with stated preferences in the CRM? If coverage is low, everything else waits.
2. **Shadow mode for two weeks.** Show Hold / Cut recommendations next to the Monday spreadsheet without acting on them, and track the override rate and what happened to each car.
3. **Consent import and audit.** Load the CRM's real consent provenance, and fix what the Guard would block before any message is sent.
4. **Calibrate the estimates.** Fit sale probability and depreciation on the group's own history, then on Spyne's network.
5. **Turn on the pooled holdout from day one**, so lift can be measured honestly at network level once enough rooftops attach.

## Repo map

```
src/app/                 routes: / · /inventory · /inventory/[vin] · /crm · /vini · /compliance · /sourcing · /onboard · /receipt · /economics · /api/{explain,classify}
src/lib/                 matchEngine · decisionEngine · guard · replyEngine · classifier · transfer · priceDrop · sourcing · media · replay · consentReport · importers · csv · holidays · vin · pricing · economics · network
src/lib/adapters/        CRM · Vini · Studio · messaging (typed seams, mocks)
src/store/               Zustand store (persisted), derived data, actions
src/data/seed.ts         generated by scripts/seed.ts
scripts/                 seed.ts · extract-spyne-style.mjs
tests/                   Vitest suites
docs/                    spyne-tokens.json · decisions.md
```
