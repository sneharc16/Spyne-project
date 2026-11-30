# Decisions: Builder vs CFO

This summarises the internal debate as recorded in the PRD (`Baton_PRD.md` §3, §5, §7). The Builder pushed for what makes the demo compelling; the CFO pushed for what a dealer and Spyne can defend on a P&L and in front of counsel.

## Where it landed

**Positioning.** Baton is a **Vini add-on**, not a product. Standalone, $399 against ~$200 COGS is thin; attached to Vini, it lowers Vini churn, which is Spyne's bigger payoff. Every feature must delete a task (the Monday aged-inventory walk, the BDC's hand-built call list) and add no new ritual.

**Economics.** The calculator defaults to the conservative case. No headline number goes above those defaults, and a pessimistic preset sits one tap away.

**Cut, with reasons**

| Cut | Why |
|---|---|
| Voice / inbound handling | Vini already does it |
| Separate chat agent or handoff card | Vini owns conversations and escalation |
| Live CRM / DMS / SMS integrations | Adapters with mocks prove the seams without integration risk |
| AI-written prices, payments, rankings | Deterministic code only; the riskiest outputs never come from a model |
| Credit, equity or payment-fit matching | No credit data, and fair-lending (ECOA) risk |
| Texting service-only customers about sales | Their consent covers service only |
| GM dashboard | A weekly email replaces it |
| Database and auth | Seeded data and client state are enough for a prototype |

## The three conditions the debate ended on

1. **Consent and live price truth.** Nothing goes out without the right consent for the channel, and every price is a token resolved against the live inventory feed at send time, as a full total price. Enforced by the Guard (L1–L9) and logged for two years.
2. **Honest pooled measurement.** 15% of matched buyers are a holdout that is never contacted. Sold-unit lift is reported only at network level with a confidence interval, and "Not yet significant" is said out loud. Rooftops see leading indicators only.
3. **Outputs land in existing tools.** Recommendations become CRM tasks and Vini briefs, and the GM gets an email. No new dashboard to log into.
